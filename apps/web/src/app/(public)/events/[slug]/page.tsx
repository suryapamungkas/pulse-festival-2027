import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { EventDetail } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { EventDetailClient } from "@/components/sections/EventDetailClient";
import { FooterSection } from "@/components/sections/FooterSection";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const event = await apiFetch<EventDetail>(`/events/${slug}`, {
      server: true,
      cache: "no-store",
    });
    return {
      title: event.title,
      description: event.description,
      openGraph: {
        title: `${event.title} — PULSE Festival 2027`,
        description: event.description,
        images: event.bannerUrl ? [{ url: event.bannerUrl, width: 1280, height: 720 }] : undefined,
      },
    };
  } catch {
    return { title: "Event Tidak Ditemukan" };
  }
}

export default async function EventDetailPage({ params }: PageProps) {
  const { slug } = await params;
  let event: EventDetail;
  try {
    event = await apiFetch<EventDetail>(`/events/${slug}`, {
      server: true,
      cache: "no-store",
    });
  } catch {
    notFound();
  }

  return (
    <>
      <EventDetailClient event={event} />
      <FooterSection />
    </>
  );
}
