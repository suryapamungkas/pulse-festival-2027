import type { EventDetail, EventSeatsSnapshot, EventSummary } from "@pulse/shared";
import { apiFetch, INTERNAL_API_URL } from "./api-client";
import {
  getShowcaseEventBySlug,
  getShowcaseEventList,
  getShowcaseSeatsSnapshot,
} from "./showcase-fallback";

function isUnconfiguredProductionLocalhost(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  try {
    const parsed = new URL(INTERNAL_API_URL);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return true;
  }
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

export async function fetchLandingData(): Promise<{
  mainEvent: EventDetail;
  otherEvents: EventSummary[];
  serverTime: string;
  showcaseMode: boolean;
}> {
  if (!isUnconfiguredProductionLocalhost()) {
    try {
      const [mainEvent, allEvents, timeRes] = await withTimeout(
        Promise.all([
          apiFetch<EventDetail>("/events/pulse-festival-2027", { server: true, cache: "no-store" }),
          apiFetch<EventSummary[]>("/events", { server: true, cache: "no-store" }),
          apiFetch<{ serverTime: string }>("/server-time", { server: true, cache: "no-store" }),
        ]),
        3500,
      );
      return {
        mainEvent,
        otherEvents: allEvents.filter((e) => e.id !== mainEvent.id),
        serverTime: timeRes.serverTime,
        showcaseMode: false,
      };
    } catch {
      // Degrade cleanly to read-only Showcase mode when API is offline
    }
  }

  const mainEvent = getShowcaseEventBySlug("pulse-festival-2027")!;
  const allEvents = getShowcaseEventList();
  return {
    mainEvent,
    otherEvents: allEvents.filter((e) => e.id !== mainEvent.id),
    serverTime: new Date().toISOString(),
    showcaseMode: true,
  };
}

export async function fetchEventDetailData(slug: string): Promise<{
  event: EventDetail;
  showcaseMode: boolean;
} | null> {
  if (!isUnconfiguredProductionLocalhost()) {
    try {
      const event = await withTimeout(
        apiFetch<EventDetail>(`/events/${slug}`, { server: true, cache: "no-store" }),
        3500,
      );
      return { event, showcaseMode: false };
    } catch {
      // Fall through to Showcase catalog if event exists there
    }
  }

  const fallback = getShowcaseEventBySlug(slug);
  if (!fallback) return null;
  return { event: fallback, showcaseMode: true };
}

export async function fetchEventSeatsData(slug: string): Promise<{
  snapshot: EventSeatsSnapshot;
  showcaseMode: boolean;
} | null> {
  if (!isUnconfiguredProductionLocalhost()) {
    try {
      const event = await withTimeout(
        apiFetch<EventDetail>(`/events/${slug}`, { server: true, cache: "no-store" }),
        3500,
      );
      const snapshot = await withTimeout(
        apiFetch<EventSeatsSnapshot>(`/events/${event.id}/seats`, {
          server: true,
          cache: "no-store",
        }),
        4000,
      );
      return { snapshot, showcaseMode: false };
    } catch {
      // Fall through to Showcase seat map when API is unreachable
    }
  }

  const fallback = getShowcaseSeatsSnapshot(slug);
  if (!fallback) return null;
  return { snapshot: fallback, showcaseMode: true };
}
