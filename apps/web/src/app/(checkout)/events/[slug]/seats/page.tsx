import { notFound } from "next/navigation";
import type { EventDetail, EventSeatsSnapshot } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { SeatMapExperience } from "@/components/seatmap/SeatMapExperience";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ section?: string }>;
}

export default async function EventSeatsPage({ params, searchParams }: PageProps) {
  const [{ slug }, { section }] = await Promise.all([params, searchParams]);

  let snapshot: EventSeatsSnapshot;
  try {
    const event = await apiFetch<EventDetail>(`/events/${slug}`, {
      server: true,
      cache: "no-store",
    });
    snapshot = await apiFetch<EventSeatsSnapshot>(`/events/${event.id}/seats`, {
      server: true,
      cache: "no-store",
    });
  } catch {
    notFound();
  }

  return <SeatMapExperience initialSnapshot={snapshot} initialSectionId={section ?? null} />;
}
