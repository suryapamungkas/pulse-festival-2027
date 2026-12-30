"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Calendar, Clock, Eye, Film, MapPin, ShieldCheck, Sparkles, Video } from "lucide-react";
import { formatRupiah, type CinemaCatalogResponse, type City } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { getShowcaseCinemaCatalog } from "@/lib/cinema-showcase-fallback";
import { CINEMA_DAY_TYPE_LABELS } from "./cinema-palette";

const CITY_STORAGE_KEY = "pulse_cinema_city";

interface CinemaCatalogClientProps {
  initialCatalog: CinemaCatalogResponse;
  initialCity: City;
  showcaseMode?: boolean;
}

export function CinemaCatalogClient({
  initialCatalog,
  initialCity,
  showcaseMode = false,
}: CinemaCatalogClientProps) {
  const [city, setCity] = React.useState<City>(initialCity);
  const [catalog, setCatalog] = React.useState<CinemaCatalogResponse>(initialCatalog);
  const [selectedCinemaId, setSelectedCinemaId] = React.useState<string>("all");
  const [selectedDate, setSelectedDate] = React.useState<string>(
    initialCatalog.showtimes[0]?.dateWib ?? "",
  );
  const [loadingCity, setLoadingCity] = React.useState(false);

  // Restore saved city preference on mount without page reload (PRD Section 5 #1 & AC-01)
  const loadCityCatalog = React.useCallback(
    async (nextCity: City) => {
      setCity(nextCity);
      setSelectedCinemaId("all");
      try {
        window.localStorage.setItem(CITY_STORAGE_KEY, nextCity);
      } catch {
        // Ignore storage restrictions
      }

      if (showcaseMode) {
        const nextCat = getShowcaseCinemaCatalog(nextCity);
        setCatalog(nextCat);
        setSelectedDate((prev) =>
          nextCat.showtimes.some((st) => st.dateWib === prev)
            ? prev
            : (nextCat.showtimes[0]?.dateWib ?? ""),
        );
        return;
      }

      setLoadingCity(true);
      try {
        const nextCat = await apiFetch<CinemaCatalogResponse>(`/cinema/catalog?city=${nextCity}`);
        setCatalog(nextCat);
        setSelectedDate((prev) =>
          nextCat.showtimes.some((st) => st.dateWib === prev)
            ? prev
            : (nextCat.showtimes[0]?.dateWib ?? ""),
        );
      } catch {
        const fallback = getShowcaseCinemaCatalog(nextCity);
        setCatalog(fallback);
      } finally {
        setLoadingCity(false);
      }
    },
    [showcaseMode],
  );

  // Keep synced when user clicks Surabaya/Jakarta links in Navbar (/?city=...)
  React.useEffect(() => {
    setCity(initialCity);
    setCatalog(initialCatalog);
    setSelectedCinemaId("all");
    setSelectedDate((prev) =>
      initialCatalog.showtimes.some((st) => st.dateWib === prev)
        ? prev
        : (initialCatalog.showtimes[0]?.dateWib ?? ""),
    );
  }, [initialCity, initialCatalog]);

  React.useEffect(() => {
    try {
      const urlHasCity = new URLSearchParams(window.location.search).has("city");
      if (urlHasCity) {
        window.localStorage.setItem(CITY_STORAGE_KEY, initialCity);
        return;
      }
      const saved = window.localStorage.getItem(CITY_STORAGE_KEY);
      if ((saved === "surabaya" || saved === "jakarta") && saved !== initialCity) {
        void loadCityCatalog(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, [initialCity, loadCityCatalog]);

  const availableDates = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const st of catalog.showtimes) {
      if (!map.has(st.dateWib)) {
        map.set(st.dateWib, st.dayType);
      }
    }
    return Array.from(map.entries()).map(([dateWib, dayType]) => ({ dateWib, dayType }));
  }, [catalog.showtimes]);

  const filteredShowtimes = React.useMemo(() => {
    return catalog.showtimes.filter((st) => {
      if (selectedCinemaId !== "all" && st.cinemaId !== selectedCinemaId) return false;
      if (selectedDate && st.dateWib !== selectedDate) return false;
      return true;
    });
  }, [catalog.showtimes, selectedCinemaId, selectedDate]);

  const activeDayType = React.useMemo(() => {
    const match = availableDates.find((d) => d.dateWib === selectedDate);
    return match?.dayType ?? "mon_thu";
  }, [availableDates, selectedDate]);

  const cityTariffSummary = React.useMemo(() => {
    const categories = [
      { id: "regular", label: "Reguler", suffix: "" },
      { id: "sweetbox", label: "Sweetbox", suffix: " / pasang" },
      { id: "premiere", label: "Premiere", suffix: "" },
    ] as const;

    return categories.map((cat) => {
      const rule = catalog.pricingRules.find(
        (r) => r.city === city && r.category === cat.id && r.dayType === activeDayType,
      );
      return {
        ...cat,
        price: rule?.price ?? 0,
      };
    });
  }, [catalog.pricingRules, city, activeDayType]);

  return (
    <div className="min-h-dvh overflow-x-clip bg-bg pb-24">
      <section className="border-b border-border bg-bg-elevated px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            PULSE CINEMA · STUDIO 3D INTERAKTIF
          </p>
          <h1 className="mt-2 font-display text-[clamp(2.5rem,6vw,4.75rem)] uppercase leading-[0.92] text-fg">
            PILIH FILM & CEK PANDANGAN KURSI 3D
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-fg-muted">
            Pilih kota, lokasi PULSE Cinema, film, tanggal, dan jam tayang WIB — lalu jelajahi
            studio 3D serta sudut pandang layar langsung dari kursi Anda sebelum checkout.
          </p>

          {/* Studio 3D Feature Highlights Strip */}
          <div className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Eye,
                title: "Pandangan Kursi 60°",
                desc: "Cek sudut & jarak layar langsung dari tiap kursi",
              },
              {
                icon: Video,
                title: "Studio 3D Interaktif",
                desc: "Putar 360°, layar 2,39:1, lampu terang & gelap",
              },
              {
                icon: Sparkles,
                title: "Reguler, Sweetbox & Premiere",
                desc: "Sofa pasangan, recliner kulit, & ruang kursi roda",
              },
              {
                icon: ShieldCheck,
                title: "Real-Time Bebas Ganda",
                desc: "Kunci atomik 10 menit, Midtrans & tiket QR",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="flex items-start gap-2.5 border border-border bg-bg/75 px-3.5 py-3"
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-lime" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-fg">
                      {feat.title}
                    </p>
                    <p className="mt-0.5 text-xs text-fg-muted">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Step 1: City Switcher (AC-01: dynamic city price update without page reload) */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-widest text-fg-muted">
              1. KOTA:
            </span>
            <div role="group" aria-label="Pilih kota bioskop" className="flex gap-2">
              {catalog.cities.map((c) => {
                const active = city === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void loadCityCatalog(c.id)}
                    className={`min-h-11 cursor-pointer border px-5 font-mono text-xs font-bold uppercase tracking-widest transition-colors ${
                      active
                        ? "border-accent-lime bg-accent-lime text-fg-on-accent"
                        : "border-border bg-bg text-fg hover:border-accent-lime"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            {loadingCity ? (
              <span className="font-mono text-xs text-accent-lime">Memuat jadwal kota...</span>
            ) : null}
          </div>

          {/* Step 2: Cinema Location & Date Filters */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-widest text-fg-muted">
              2. BIOSKOP:
            </span>
            <button
              type="button"
              aria-pressed={selectedCinemaId === "all"}
              onClick={() => setSelectedCinemaId("all")}
              className={`min-h-11 cursor-pointer border px-3.5 font-mono text-xs uppercase tracking-wider ${
                selectedCinemaId === "all"
                  ? "border-accent-lime bg-accent-lime/15 text-accent-lime"
                  : "border-border bg-bg text-fg-muted hover:text-fg"
              }`}
            >
              Semua Lokasi ({catalog.cinemas.length})
            </button>
            {catalog.cinemas.map((cin) => (
              <button
                key={cin.id}
                type="button"
                aria-pressed={selectedCinemaId === cin.id}
                onClick={() => setSelectedCinemaId(cin.id)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 border px-3.5 font-mono text-xs uppercase tracking-wider ${
                  selectedCinemaId === cin.id
                    ? "border-accent-lime bg-accent-lime/15 text-accent-lime"
                    : "border-border bg-bg text-fg-muted hover:text-fg"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {cin.name}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs uppercase tracking-widest text-fg-muted">
              3. TANGGAL:
            </span>
            {availableDates.map((d) => (
              <button
                key={d.dateWib}
                type="button"
                aria-pressed={selectedDate === d.dateWib}
                onClick={() => setSelectedDate(d.dateWib)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 border px-3.5 font-mono text-xs uppercase tracking-wider ${
                  selectedDate === d.dateWib
                    ? "border-accent-violet bg-accent-violet/20 font-bold text-fg"
                    : "border-border bg-bg text-fg-muted hover:text-fg"
                }`}
              >
                <Calendar className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
                <span>{d.dateWib}</span>
                <span className="text-[10px] text-accent-lime">
                  {CINEMA_DAY_TYPE_LABELS[d.dayType as keyof typeof CINEMA_DAY_TYPE_LABELS] ??
                    d.dayType}
                </span>
              </button>
            ))}
          </div>

          {/* Live City & Day-Type Tariff Strip (AC-01: updates immediately on city/date switch without reload) */}
          <div
            data-testid="cinema-city-tariffs"
            className="mt-5 grid gap-2.5 border border-border bg-bg/70 p-3.5 sm:grid-cols-3"
          >
            {cityTariffSummary.map((item) => (
              <div
                key={item.id}
                className="flex items-baseline justify-between border border-border/70 bg-bg-elevated px-3.5 py-2.5"
              >
                <span className="font-mono text-[11px] uppercase tracking-wider text-fg-muted">
                  {item.label} (
                  {CINEMA_DAY_TYPE_LABELS[activeDayType as keyof typeof CINEMA_DAY_TYPE_LABELS] ??
                    activeDayType}
                  )
                </span>
                <span className="font-mono text-sm font-bold text-accent-lime">
                  {formatRupiah(item.price)}
                  {item.suffix}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Movie Cards + Dynamic Showtimes */}
      <section
        id="jadwal-tayang"
        className="mx-auto mt-10 max-w-7xl scroll-mt-20 px-4 sm:px-6 lg:px-8"
      >
        <div className="grid gap-6 md:grid-cols-2">
          {catalog.movies.map((movie) => {
            const movieShowtimes = filteredShowtimes.filter((st) => st.movieId === movie.id);
            const isMature = movie.ageRating === "17+" || movie.ageRating === "21+";

            return (
              <article key={movie.id} className="flex flex-col border border-border bg-bg-elevated">
                <div className="flex flex-col gap-4 p-5 sm:flex-row">
                  <div className="relative h-44 w-full shrink-0 overflow-hidden border border-border bg-surface sm:h-40 sm:w-32">
                    <Image
                      src={movie.posterUrl}
                      alt={`Poster film ${movie.title}`}
                      fill
                      sizes="(max-width: 640px) 100vw, 128px"
                      className="object-cover"
                    />
                    <span
                      className={`absolute left-2 top-2 border px-2 py-0.5 font-mono text-[11px] font-bold ${
                        isMature
                          ? "border-accent-pink bg-bg/90 text-accent-pink"
                          : "border-accent-lime bg-bg/90 text-accent-lime"
                      }`}
                    >
                      {movie.ageRating}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] uppercase tracking-widest text-accent-lime">
                      {movie.genre} · {movie.durationMinutes} MENIT
                    </p>
                    <h2 className="mt-1 font-display text-3xl uppercase tracking-wide text-fg">
                      {movie.title}
                    </h2>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-fg-muted">
                      {movie.synopsis}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border bg-bg/60 p-5">
                  <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-fg-muted">
                    <Film className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
                    JADWAL TAYANG ({selectedDate || "SEMUA TANGGAL"})
                  </p>
                  {movieShowtimes.length === 0 ? (
                    <p className="font-mono text-xs text-fg-muted">
                      Tidak ada jadwal tayang untuk kombinasi filter tanggal/bioskop ini.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {movieShowtimes.map((st) => (
                        <Link
                          key={st.id}
                          href={`/showtimes/${st.id}/seats`}
                          className="group flex flex-col justify-between border border-border bg-bg-elevated p-3 transition-colors hover:border-accent-lime"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-fg group-hover:text-accent-lime">
                              <Clock className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
                              {st.timeWib}
                            </span>
                            <span className="border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] uppercase text-fg-muted">
                              {st.studioType === "premiere" ? "Premiere" : "Reguler"}
                            </span>
                          </div>
                          <p className="mt-1.5 truncate font-mono text-[11px] text-fg-muted">
                            {st.cinemaName}
                          </p>
                          <div className="mt-2 flex items-center justify-between font-mono text-xs">
                            <span className="font-bold text-accent-lime">
                              Mulai {formatRupiah(st.minPrice)}
                            </span>
                            <span className="text-[10px] text-fg-muted">
                              {st.availableSeats} kursi
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
