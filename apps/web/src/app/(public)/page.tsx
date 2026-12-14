import type { EventDetail, EventSummary } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { HeroSection } from "@/components/sections/HeroSection";
import { CountdownSection } from "@/components/sections/CountdownSection";
import { AboutSection } from "@/components/sections/AboutSection";
import { LineupSection } from "@/components/sections/LineupSection";
import { ScheduleSection } from "@/components/sections/ScheduleSection";
import { VenueSection } from "@/components/sections/VenueSection";
import { TicketsCtaSection } from "@/components/sections/TicketsCtaSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { FooterSection } from "@/components/sections/FooterSection";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const [mainEvent, allEvents, timeRes] = await Promise.all([
    apiFetch<EventDetail>("/events/pulse-festival-2027", { server: true, cache: "no-store" }),
    apiFetch<EventSummary[]>("/events", { server: true, cache: "no-store" }),
    apiFetch<{ serverTime: string }>("/server-time", { server: true, cache: "no-store" }),
  ]);

  const otherEvents = allEvents.filter((e) => e.id !== mainEvent.id);

  return (
    <>
      <HeroSection event={mainEvent} />
      <CountdownSection targetIso={mainEvent.startAt} initialServerIso={timeRes.serverTime} />
      <AboutSection />
      <LineupSection artists={mainEvent.artists} />
      <ScheduleSection schedules={mainEvent.schedules} />
      <VenueSection venue={mainEvent.venue} eventSlug={mainEvent.slug} />
      <TicketsCtaSection event={mainEvent} otherEvents={otherEvents} />
      <FaqSection faqs={mainEvent.faqs} />
      <FooterSection />
    </>
  );
}
