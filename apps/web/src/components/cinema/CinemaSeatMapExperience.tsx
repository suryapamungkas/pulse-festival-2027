"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Eye,
  Grid2x2,
  Lamp,
  Layers,
  MapPin,
  ShieldAlert,
  Ticket,
  Trash2,
} from "lucide-react";
import {
  calculateCinemaBookingTotal,
  formatRupiah,
  requiresAgeConfirmation,
  type BookingDetail,
  type Category,
  type CinemaShowtimeSeatDto,
  type CinemaShowtimeSeatsSnapshot,
} from "@pulse/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useDeviceCapability } from "@/hooks/useDeviceCapability";
import { useAuthStore } from "@/stores/auth-store";
import { useSeatSelection } from "@/stores/useSeatSelection";
import { useToastStore } from "@/stores/toast-store";
import { Button } from "@/components/ui/Button";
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
  const setActiveCategory = useSeatSelection((s) => s.setActiveCategory);
  const setFocusedSeat = useSeatSelection((s) => s.setFocusedSeat);
  const setHoveredSeat = useSeatSelection((s) => s.setHoveredSeat);
  const toggleSeat = useSeatSelection((s) => s.toggleSeat);
  const clearSelection = useSeatSelection((s) => s.clearSelection);

  const [viewMode, setViewMode] = React.useState<"category" | "2d" | "3d">("3d");
  const [lightsOn, setLightsOn] = React.useState(true);
  const [povSeatId, setPovSeatId] = React.useState<string | null>(null);
  const [povRequestNonce, setPovRequestNonce] = React.useState(0);
  const [ageConfirmed, setAgeConfirmed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    hydrate(
      initialSnapshot.showtimeId,
      initialSnapshot.eventId,
      initialSnapshot.seats,
      initialSnapshot.maxSeatsPerBooking,
    );
  }, [initialSnapshot, hydrate]);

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
  const summaryEntries = React.useMemo(() => {
    const seenPairs = new Set<string>();
    const entries: Array<{
      key: string;
      seatId: string;
      label: string;
      subLabel: string;
      price: number;
      category: Category;
    }> = [];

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
        },
      });
      clearSelection();
      router.push(`/checkout/${booking.id}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "SEAT_UNAVAILABLE") {
        const conflictIds = (err.details?.seatIds as string[] | undefined) ?? [];
        const conflictLabels = conflictIds.map((id) => seatsById[id]?.seatKey ?? id).join(", ");
        pushToast({
          variant: "error",
          title: conflictLabels
            ? `Kursi ${conflictLabels} baru saja diambil. Pilih kursi pengganti.`
            : "Kursi baru saja diambil. Pilih kursi pengganti.",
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

  return (
    <div className="min-h-dvh bg-bg pb-24">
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
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted hover:border-accent-lime hover:text-fg"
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
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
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
          {/* Category filter pills */}
          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={activeCategory === "all"}
              onClick={() => setActiveCategory("all")}
              className={`min-h-10 cursor-pointer border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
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
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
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

        {/* Sticky Booking Summary Panel */}
        <aside className="min-w-0 lg:col-span-4">
          <div className="sticky top-24 border border-border bg-bg-elevated p-5">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-widest text-accent-lime">
                  RINGKASAN KURSI
                </p>
                <h2 className="font-display text-3xl uppercase tracking-wide text-fg">
                  {selectedSeatIds.length} / {initialSnapshot.maxSeatsPerBooking} KURSI
                </h2>
              </div>
              {selectedSeatIds.length > 0 ? (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-border px-2.5 font-mono text-[11px] uppercase text-fg-muted hover:border-danger hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus
                </button>
              ) : null}
            </div>

            <div className="mt-4 min-h-32">
              {summaryEntries.length === 0 ? (
                <div className="flex h-32 flex-col items-center justify-center border border-dashed border-border p-4 text-center">
                  <Ticket className="h-6 w-6 text-fg-muted" aria-hidden="true" />
                  <p className="mt-2 font-mono text-xs text-fg-muted">
                    Pilih kursi di denah untuk melihat harga.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {summaryEntries.map((entry) => (
                    <li
                      key={entry.key}
                      className="flex items-center justify-between border border-border bg-bg px-3 py-2.5"
                    >
                      <div>
                        <p className="font-mono text-xs font-bold uppercase text-fg">
                          {entry.label}
                        </p>
                        <p className="font-mono text-[11px] text-accent-lime">
                          {formatRupiah(entry.price)} ·{" "}
                          <span className="text-fg-muted">{entry.subLabel}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenPov(entry.seatId)}
                          title={`Cek pandangan kursi ${entry.label}`}
                          aria-label={`Lihat pandangan kursi dari ${entry.label}`}
                          className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-border text-fg-muted hover:border-accent-pink hover:text-accent-pink"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSeat(entry.seatId)}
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

            {needsAgeCheck ? (
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 border border-accent-pink/50 bg-accent-pink/10 p-3 text-xs text-fg">
                <input
                  type="checkbox"
                  checked={ageConfirmed}
                  onChange={(e) => setAgeConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-accent-pink"
                />
                <span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold uppercase text-accent-pink">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Konfirmasi Usia {initialSnapshot.movie.ageRating}
                  </span>
                  <span className="mt-0.5 block text-fg-muted">
                    Saya memastikan seluruh penonton memenuhi batas usia LSF{" "}
                    {initialSnapshot.movie.ageRating}.
                  </span>
                </span>
              </label>
            ) : null}

            <div className="mt-5 border-t border-border pt-4">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-xs uppercase tracking-widest text-fg-muted">
                  TOTAL
                </span>
                <span className="font-mono text-2xl font-bold text-accent-lime">
                  {formatRupiah(estimatedTotal)}
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-fg-muted">
                Biaya layanan {formatRupiah(initialSnapshot.serviceFee)} · Harga dihitung ulang di
                server saat kursi dikunci.
              </p>

              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={submitting}
                disabled={selectedSeatIds.length === 0 || submitting}
                onClick={handleCheckout}
                className="mt-4 w-full"
              >
                Lanjut ke checkout
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
