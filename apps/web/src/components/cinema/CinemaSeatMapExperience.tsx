"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Box,
  Grid2x2,
  Lamp,
  Layers,
  MapPin,
  Radio,
  Sparkles,
  WifiOff,
} from "lucide-react";
import {
  calculateCinemaBookingTotal,
  detectStrandedSingleSeat,
  formatRupiah,
  recommendBestCinemaSeats,
  requiresAgeConfirmation,
  type BookingDetail,
  type Category,
  type CinemaShowtimeSeatDto,
  type CinemaShowtimeSeatsSnapshot,
} from "@pulse/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useDeviceCapability } from "@/hooks/useDeviceCapability";
import { formatConflictEvictionMessage, useSeatRealtime } from "@/hooks/useSeatRealtime";
import { useAuthStore } from "@/stores/auth-store";
import { useSeatSelection } from "@/stores/useSeatSelection";
import { useToastStore } from "@/stores/toast-store";
import { Button } from "@/components/ui/Button";
import { BookingSummary, type CinemaSummaryEntry } from "./BookingSummary";
import type { CinemaCameraPreset } from "./cinema-geometry";
import { SeatGrid2D } from "./SeatGrid2D";

const CinemaScene = dynamic(() => import("./CinemaScene").then((mod) => mod.CinemaScene), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      className="flex h-[clamp(420px,70vh,720px)] flex-col items-center justify-center gap-3 border border-border bg-bg-elevated font-mono text-xs uppercase tracking-widest text-fg-muted"
    >
      <div className="h-8 w-8 animate-spin border-2 border-border border-t-accent-lime" />
      <span>Memuat Studio 3D PULSE Cinema...</span>
    </div>
  ),
});

interface CinemaSeatMapExperienceProps {
  initialSnapshot: CinemaShowtimeSeatsSnapshot;
  showcaseMode?: boolean;
  showPerfHud?: boolean;
}

const CATEGORY_LABELS: Record<Category, string> = {
  regular: "Reguler",
  sweetbox: "Sweetbox",
  premiere: "Premiere",
  wheelchair: "Kursi Roda",
};

const DAY_TYPE_LABELS: Record<string, string> = {
  mon_thu: "Senin–Kamis",
  fri: "Jumat",
  weekend_holiday: "Akhir Pekan / Libur",
};

export function CinemaSeatMapExperience({
  initialSnapshot,
  showcaseMode = false,
  showPerfHud = false,
}: CinemaSeatMapExperienceProps) {
  const router = useRouter();
  const { webglSupported, lowTier } = useDeviceCapability();
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  const hydrate = useSeatSelection((s) => s.hydrate);
  const seatsById = useSeatSelection((s) => s.seatsById);
  const seatOrder = useSeatSelection((s) => s.seatOrder);
  const selectedSeatIds = useSeatSelection((s) => s.selectedSeatIds);
  const activeCategory = useSeatSelection((s) => s.activeCategory);
  const focusedSeatId = useSeatSelection((s) => s.focusedSeatId);
  const hoveredSeatId = useSeatSelection((s) => s.hoveredSeatId);
  const connectionStatus = useSeatSelection((s) => s.connectionStatus);
  const setActiveCategory = useSeatSelection((s) => s.setActiveCategory);
  const setFocusedSeat = useSeatSelection((s) => s.setFocusedSeat);
  const setHoveredSeat = useSeatSelection((s) => s.setHoveredSeat);
  const toggleSeat = useSeatSelection((s) => s.toggleSeat);
  const setSelectedSeats = useSeatSelection((s) => s.setSelectedSeats);
  const clearSelection = useSeatSelection((s) => s.clearSelection);

  const [viewMode, setViewMode] = React.useState<"category" | "2d" | "3d">("3d");
  const [lightsOn, setLightsOn] = React.useState(true);
  const [povSeatId, setPovSeatId] = React.useState<string | null>(null);
  const [povRequestNonce, setPovRequestNonce] = React.useState(0);
  const [ageConfirmed, setAgeConfirmed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [recommendCount, setRecommendCount] = React.useState<number>(2);
  // PRD FR-14: Stranded single-seat warning is OFF by default
  const [warnStrandedSeat, setWarnStrandedSeat] = React.useState<boolean>(false);

  React.useEffect(() => {
    hydrate(
      initialSnapshot.showtimeId,
      initialSnapshot.eventId,
      initialSnapshot.seats,
      initialSnapshot.maxSeatsPerBooking,
    );
  }, [initialSnapshot, hydrate]);

  // Live Socket.IO subscription & automatic conflict eviction (FR-07, AC-04, AC-06, AC-07)
  useSeatRealtime({
    showtimeId: initialSnapshot.showtimeId,
    eventId: initialSnapshot.eventId,
    enabled: !showcaseMode,
  });

  // Default to 2D when WebGL is unsupported or on low-end mobile devices (PRD Section 9 & FR-10)
  React.useEffect(() => {
    if (!webglSupported) {
      setViewMode("2d");
      return;
    }
    if (lowTier && window.matchMedia("(max-width: 768px)").matches) {
      setViewMode("2d");
    }
  }, [webglSupported, lowTier]);

  const allSeats = React.useMemo(
    () =>
      seatOrder.length > 0
        ? seatOrder.map((id) => seatsById[id]).filter((s): s is CinemaShowtimeSeatDto => Boolean(s))
        : initialSnapshot.seats,
    [seatOrder, seatsById, initialSnapshot.seats],
  );

  const liveSnapshot = React.useMemo(
    () => ({ ...initialSnapshot, seats: allSeats }),
    [initialSnapshot, allSeats],
  );

  const presentCategories = React.useMemo(() => {
    const order: Category[] = ["regular", "sweetbox", "premiere", "wheelchair"];
    const set = new Set(allSeats.map((s) => s.category));
    return order.filter((cat) => set.has(cat));
  }, [allSeats]);

  const selectedSeats = React.useMemo(
    () =>
      selectedSeatIds
        .map((id) => seatsById[id])
        .filter((s): s is CinemaShowtimeSeatDto => Boolean(s)),
    [selectedSeatIds, seatsById],
  );

  // Group sweetbox pairs cleanly for summary display while preserving exact seat count
  const summaryEntries: CinemaSummaryEntry[] = React.useMemo(() => {
    const seenPairs = new Set<string>();
    const entries: CinemaSummaryEntry[] = [];

    for (const seat of selectedSeats) {
      if (seat.category === "sweetbox" && seat.pairId) {
        if (seenPairs.has(seat.pairId)) continue;
        seenPairs.add(seat.pairId);
        entries.push({
          key: seat.pairId,
          seatId: seat.id,
          label: `Sweetbox · ${seat.pairId}`,
          subLabel: "1 pasang (2 kursi)",
          price: seat.displayPrice,
          category: "sweetbox",
        });
      } else {
        entries.push({
          key: seat.id,
          seatId: seat.id,
          label: `${CATEGORY_LABELS[seat.category]} · ${seat.row}${seat.number}`,
          subLabel: `Baris ${seat.row} Kursi ${seat.number}`,
          price: seat.unitPrice,
          category: seat.category,
        });
      }
    }
    return entries;
  }, [selectedSeats]);

  const estimatedTotal = calculateCinemaBookingTotal(
    selectedSeats.map((s) => s.unitPrice),
    initialSnapshot.serviceFee,
  );

  const strandedSeatKeys = React.useMemo(() => {
    if (!warnStrandedSeat) return [];
    return detectStrandedSingleSeat(initialSnapshot.studio.layout, allSeats, selectedSeatIds);
  }, [warnStrandedSeat, initialSnapshot.studio.layout, allSeats, selectedSeatIds]);

  const needsAgeCheck = requiresAgeConfirmation(initialSnapshot.movie.ageRating);

  const handleToggleSeat = React.useCallback(
    (seatId: string) => {
      const res = toggleSeat(seatId);
      if (!res.ok) {
        if (res.reason === "LIMIT") {
          pushToast({
            variant: "warning",
            title: `Maksimal ${initialSnapshot.maxSeatsPerBooking} kursi per transaksi.`,
            description: "Lepas salah satu kursi terlebih dahulu sebelum memilih kursi lain.",
          });
        } else if (res.reason === "UNAVAILABLE") {
          pushToast({
            variant: "error",
            title: "Kursi tidak tersedia",
            description: "Kursi tersebut sedang dikunci, sudah terjual, atau nonaktif.",
          });
        }
      }
    },
    [toggleSeat, pushToast, initialSnapshot.maxSeatsPerBooking],
  );

  // FR-13: Recommend contiguous seats in the comfortable viewing zone closest to center
  const handleRecommendSeats = React.useCallback(() => {
    const rec = recommendBestCinemaSeats(
      initialSnapshot.studio.layout,
      allSeats,
      recommendCount,
      activeCategory,
    );
    if (!rec) {
      pushToast({
        variant: "warning",
        title: `Tidak ditemukan ${recommendCount} kursi bersebelahan tersedia`,
        description:
          activeCategory === "sweetbox" && recommendCount % 2 !== 0
            ? "Sweetbox wajib berpasangan (pilih jumlah genap: 2, 4, atau 6 kursi)."
            : "Coba ubah jumlah kursi atau pilih filter kategori Semua.",
      });
      return;
    }

    setSelectedSeats(rec.seatIds);
    const firstId = rec.seatIds[0] ?? null;
    if (firstId) setFocusedSeat(firstId);
    pushToast({
      variant: "success",
      title: `Rekomendasi dipilih: ${rec.seatKeys.join(", ")}`,
      description: `Baris ${rec.row} · Sudut pandang ${rec.viewingAngleDeg}° (${rec.comfortLabel}).`,
    });
  }, [
    initialSnapshot.studio.layout,
    allSeats,
    recommendCount,
    activeCategory,
    setSelectedSeats,
    setFocusedSeat,
    pushToast,
  ]);

  const handleOpenPov = React.useCallback(
    (seatId: string) => {
      setPovSeatId(seatId);
      setFocusedSeat(seatId);
      setViewMode("3d");
      setLightsOn(false); // PRD Section 7: Dark mode auto-activates on POV
      setPovRequestNonce((n) => n + 1);
    },
    [setFocusedSeat],
  );

  const handleCameraModeChange = React.useCallback((mode: CinemaCameraPreset) => {
    if (mode === "pov") {
      setLightsOn(false);
    } else {
      setLightsOn(true);
    }
  }, []);

  const handleCheckout = async () => {
    if (selectedSeatIds.length === 0) return;
    if (needsAgeCheck && !ageConfirmed) {
      pushToast({
        variant: "warning",
        title: `Konfirmasi usia ${initialSnapshot.movie.ageRating} diperlukan`,
        description: "Centang konfirmasi usia sebelum melanjutkan ke checkout.",
      });
      return;
    }

    if (showcaseMode) {
      pushToast({
        variant: "info",
        title: "Mode Showcase Aktif",
        description:
          "Pemilihan kursi 3D/2D & pandangan kursi aktif. Hubungkan backend API untuk penguncian kursi & checkout Midtrans.",
      });
      return;
    }

    if (!user) {
      pushToast({
        variant: "info",
        title: "Masuk untuk melanjutkan checkout",
        description: "Akun diperlukan untuk mengunci kursi selama 10 menit.",
      });
      router.push(
        `/login?redirect=${encodeURIComponent(`/cinema/showtimes/${initialSnapshot.showtimeId}/seats`)}`,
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
          ageConfirmed: needsAgeCheck ? ageConfirmed : undefined,
          expectedTotal: estimatedTotal,
        },
      });
      clearSelection();
      router.push(`/checkout/${booking.id}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "SEAT_UNAVAILABLE") {
        const conflictIds = (err.details?.seatIds as string[] | undefined) ?? [];
        const conflictKeys = conflictIds.map((id) => seatsById[id]?.seatKey ?? id);
        if (conflictIds.length > 0) {
          useSeatSelection
            .getState()
            .applyStatusBatch(conflictIds.map((seatId) => ({ seatId, status: "locked" })));
        }
        pushToast({
          variant: "error",
          title: formatConflictEvictionMessage(conflictKeys),
          description: err.message,
        });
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

  const liveBadge = showcaseMode
    ? { label: "Mode Showcase", tone: "border-border bg-bg text-fg-muted", online: false }
    : connectionStatus === "connected"
      ? {
          label: "Live Real-Time",
          tone: "border-success/50 bg-success/10 text-success",
          online: true,
        }
      : connectionStatus === "polling"
        ? {
            label: "Mode Polling",
            tone: "border-warning/50 bg-warning/10 text-warning",
            online: false,
          }
        : {
            label: "Menghubungkan...",
            tone: "border-border bg-bg text-fg-muted",
            online: false,
          };

  return (
    <div className="min-h-dvh overflow-x-clip bg-bg pb-32 lg:pb-24">
      {/* Studio Showtime Header (PRD Section 9) */}
      <div className="border-b border-border bg-bg-elevated px-4 py-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <Link
              href={`/cinema?city=${initialSnapshot.city}`}
              className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-fg-muted hover:text-accent-lime"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali ke Jadwal PULSE Cinema
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl uppercase tracking-wide text-fg sm:text-4xl">
                {initialSnapshot.movie.title}
              </h1>
              <span
                className={`border px-2 py-0.5 font-mono text-xs font-bold uppercase ${
                  needsAgeCheck
                    ? "border-accent-pink/70 bg-accent-pink/15 text-accent-pink"
                    : "border-accent-lime/60 bg-accent-lime/10 text-accent-lime"
                }`}
              >
                {initialSnapshot.movie.ageRating}
              </span>
              <span
                data-testid="cinema-realtime-badge"
                className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${liveBadge.tone}`}
              >
                {liveBadge.online ? (
                  <Radio className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                )}
                {liveBadge.label}
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-fg-muted">
              <span className="inline-flex items-center gap-1 text-fg">
                <MapPin className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
                {initialSnapshot.cinema.name} · {initialSnapshot.studio.name}
              </span>
              <span>
                {initialSnapshot.dateWib} · {initialSnapshot.timeWib}
              </span>
              <span className="text-accent-lime">
                Tarif {DAY_TYPE_LABELS[initialSnapshot.dayType] ?? initialSnapshot.dayType}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Studio Lighting Toggle (FR-12) */}
            {viewMode === "3d" ? (
              <button
                type="button"
                aria-pressed={!lightsOn}
                onClick={() => setLightsOn((prev) => !prev)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted hover:border-accent-lime hover:text-fg"
              >
                <Lamp className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
                Lampu: {lightsOn ? "Terang" : "Gelap"}
              </button>
            ) : null}

            {/* View Mode Switcher: Kategori | 2D Kursi | 3D Studio (FR-04) */}
            <div
              role="group"
              aria-label="Mode tampilan denah studio"
              className="flex border border-border bg-bg p-0.5"
            >
              {(
                [
                  { id: "category", label: "Kategori", icon: Layers },
                  { id: "2d", label: "2D Kursi", icon: Grid2x2 },
                  { id: "3d", label: "3D Studio", icon: Box },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = viewMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setViewMode(opt.id)}
                    className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                      active
                        ? "bg-accent-lime font-bold text-fg-on-accent"
                        : "text-fg-muted hover:text-fg"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Layout: Canvas Left (8 cols) + Sticky Summary Right (4 cols) */}
      <div className="mx-auto mt-5 grid max-w-7xl grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="min-w-0 lg:col-span-8">
          {/* Calm Non-WebGL 2D Fallback Notice (FR-10 & AC-11) */}
          {!webglSupported ? (
            <div
              role="status"
              data-testid="cinema-webgl-fallback-banner"
              className="mb-3 border border-warning/50 bg-warning/10 px-3.5 py-2.5 font-mono text-xs text-fg"
            >
              <strong className="uppercase text-warning">Mode 2D Otomatis: </strong>
              Perangkat atau browser tidak mendukung WebGL. Seluruh pemesanan tetap berjalan penuh
              lewat denah 2D Kursi.
            </div>
          ) : null}

          {/* Category filter pills + FR-13 smart recommendation + FR-14 optional stranded warning */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={activeCategory === "all"}
                onClick={() => setActiveCategory("all")}
                className={`min-h-11 cursor-pointer border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                  activeCategory === "all"
                    ? "border-accent-lime bg-accent-lime/15 font-bold text-accent-lime"
                    : "border-border bg-bg-elevated text-fg-muted hover:text-fg"
                }`}
              >
                Semua ({allSeats.length})
              </button>
              {presentCategories.map((cat) => {
                const avail = allSeats.filter(
                  (s) => s.category === cat && s.status === "available",
                ).length;
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveCategory(cat)}
                    className={`inline-flex min-h-11 cursor-pointer items-center gap-2 border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                      active
                        ? "border-accent-lime bg-surface font-bold text-fg"
                        : "border-border bg-bg-elevated text-fg-muted hover:text-fg"
                    }`}
                  >
                    <span>{CATEGORY_LABELS[cat]}</span>
                    <span className="text-accent-lime">
                      {formatRupiah(initialSnapshot.categoryPrices[cat])}
                      {cat === "sweetbox" ? "/psg" : ""}
                    </span>
                    <span className="text-fg-muted">({avail})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FR-13 Seat Recommendation & FR-14 Optional Stranded-Seat Rule (Default OFF) */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-border bg-bg-elevated px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="recommend-seat-count"
                className="font-mono text-[11px] uppercase tracking-wider text-fg-muted"
              >
                Pilih cepat:
              </label>
              <select
                id="recommend-seat-count"
                value={recommendCount}
                onChange={(e) => setRecommendCount(Number(e.target.value))}
                className="min-h-11 cursor-pointer border border-border bg-bg px-2.5 font-mono text-xs text-fg focus:border-accent-lime focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} kursi
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRecommendSeats}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 border border-accent-lime/70 bg-accent-lime/10 px-3.5 font-mono text-[11px] font-bold uppercase tracking-wider text-accent-lime transition-colors hover:bg-accent-lime hover:text-fg-on-accent"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Rekomendasi kursi
              </button>
            </div>

            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-mono text-[11px] text-fg-muted">
              <input
                type="checkbox"
                checked={warnStrandedSeat}
                onChange={(e) => setWarnStrandedSeat(e.target.checked)}
                className="h-4 w-4 accent-accent-lime"
              />
              <span>Peringatan kursi terjepit</span>
            </label>
          </div>

          {viewMode === "category" ? (
            <div className="grid gap-4 border border-border bg-bg-elevated p-5 sm:grid-cols-2">
              {presentCategories.map((cat) => {
                const catSeats = allSeats.filter((s) => s.category === cat);
                const availCount = catSeats.filter((s) => s.status === "available").length;
                return (
                  <div
                    key={cat}
                    className="flex flex-col justify-between border border-border bg-bg p-5"
                  >
                    <div>
                      <p className="font-mono text-xs uppercase tracking-widest text-accent-lime">
                        {CATEGORY_LABELS[cat]}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-fg">
                        {formatRupiah(initialSnapshot.categoryPrices[cat])}
                        {cat === "sweetbox" ? (
                          <span className="ml-1 text-xs font-normal text-fg-muted">/ pasang</span>
                        ) : null}
                      </p>
                      <p className="mt-2 font-mono text-xs text-fg-muted">
                        Tersedia {availCount} dari {catSeats.length} kursi
                      </p>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setActiveCategory(cat);
                          setViewMode("3d");
                        }}
                      >
                        Lihat di 3D Studio
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveCategory(cat);
                          setViewMode("2d");
                        }}
                      >
                        Buka 2D
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : viewMode === "2d" ? (
            <SeatGrid2D
              layout={initialSnapshot.studio.layout}
              seats={allSeats}
              selectedSeatIds={selectedSeatIds}
              hoveredSeatId={hoveredSeatId}
              focusedSeatId={focusedSeatId}
              activeCategory={activeCategory}
              onToggleSeat={handleToggleSeat}
              onFocusSeat={setFocusedSeat}
              onHoverSeat={setHoveredSeat}
            />
          ) : (
            <CinemaScene
              snapshot={liveSnapshot}
              selectedSeatIds={selectedSeatIds}
              hoveredSeatId={hoveredSeatId}
              focusedSeatId={focusedSeatId}
              activeCategory={activeCategory}
              povSeatId={povSeatId}
              povRequestNonce={povRequestNonce}
              lightsOn={lightsOn}
              showPerfHud={showPerfHud}
              onHoverSeat={setHoveredSeat}
              onClickSeat={(seatId) => {
                setFocusedSeat(seatId);
                handleToggleSeat(seatId);
              }}
              onCameraModeChange={handleCameraModeChange}
              onFallbackTo2D={() => setViewMode("2d")}
            />
          )}
        </div>

        {/* Sticky Booking Summary Panel (PRD Section 10) */}
        <BookingSummary
          selectedCount={selectedSeatIds.length}
          maxSeats={initialSnapshot.maxSeatsPerBooking}
          entries={summaryEntries}
          estimatedTotal={estimatedTotal}
          serviceFee={initialSnapshot.serviceFee}
          needsAgeCheck={needsAgeCheck}
          ageRating={initialSnapshot.movie.ageRating}
          ageConfirmed={ageConfirmed}
          strandedSeatKeys={strandedSeatKeys}
          submitting={submitting}
          onAgeConfirmedChange={setAgeConfirmed}
          onClear={clearSelection}
          onOpenPov={handleOpenPov}
          onRemoveSeat={handleToggleSeat}
          onCheckout={handleCheckout}
        />
      </div>
    </div>
  );
}
