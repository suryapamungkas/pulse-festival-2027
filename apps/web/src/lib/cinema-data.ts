import type { CinemaCatalogResponse, CinemaShowtimeSeatsSnapshot, City } from "@pulse/shared";
import { apiFetch, INTERNAL_API_URL, isLocalHostname } from "./api-client";
import {
  getShowcaseCinemaCatalog,
  getShowcaseCinemaShowtimeSeats,
} from "./cinema-showcase-fallback";

function isUnconfiguredProductionLocalhost(): boolean {
  return process.env.NODE_ENV === "production" && isLocalHostname(INTERNAL_API_URL);
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("API timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchCinemaCatalog(
  city?: City,
  date?: string,
): Promise<{ catalog: CinemaCatalogResponse; showcaseMode: boolean }> {
  if (!isUnconfiguredProductionLocalhost()) {
    try {
      const params = new URLSearchParams();
      if (city) params.set("city", city);
      if (date) params.set("date", date);
      const qs = params.toString();
      const catalog = await withTimeout(
        apiFetch<CinemaCatalogResponse>(`/cinema/catalog${qs ? `?${qs}` : ""}`, {
          server: true,
          cache: "no-store",
        }),
        3500,
      );
      return { catalog, showcaseMode: false };
    } catch {
      // Degrade cleanly to read-only Showcase catalog when API is offline
    }
  }

  return {
    catalog: getShowcaseCinemaCatalog(city, date),
    showcaseMode: true,
  };
}

export async function fetchCinemaShowtimeSeats(
  showtimeId: string,
): Promise<{ snapshot: CinemaShowtimeSeatsSnapshot; showcaseMode: boolean } | null> {
  if (!isUnconfiguredProductionLocalhost()) {
    try {
      const snapshot = await withTimeout(
        apiFetch<CinemaShowtimeSeatsSnapshot>(`/cinema/showtimes/${showtimeId}/seats`, {
          server: true,
          cache: "no-store",
        }),
        4000,
      );
      return { snapshot, showcaseMode: false };
    } catch {
      // Degrade cleanly to Showcase showtime seats when API is unreachable
    }
  }

  const fallback = getShowcaseCinemaShowtimeSeats(showtimeId);
  if (!fallback) return null;
  return { snapshot: fallback, showcaseMode: true };
}
