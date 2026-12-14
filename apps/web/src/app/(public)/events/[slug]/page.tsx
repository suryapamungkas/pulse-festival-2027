import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchEventDetailData } from "@/lib/public-data";
import { EventDetailClient } from "@/components/sections/EventDetailClient";
import { FooterSection } from "@/components/sections/FooterSection";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await fetchEventDetailData(slug);
  if (!result) {
    return { title: "Event Tidak Ditemukan" };
  }
  const { event } = result;
  return {
    title: event.title,
    description: event.description,
    openGraph: {
      title: `${event.title} — PULSE Festival 2027`,
      description: event.description,
      images: event.bannerUrl ? [{ url: event.bannerUrl, width: 1280, height: 720 }] : undefined,
    },
  };
}

export default async function EventDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const result = await fetchEventDetailData(slug);
  if (!result) {
    notFound();
  }

  return (
    <>
      <EventDetailClient event={result.event} showcaseMode={result.showcaseMode} />
      <FooterSection />
    </>
  );
}
