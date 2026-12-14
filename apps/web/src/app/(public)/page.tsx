import { fetchLandingData } from "@/lib/public-data";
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
  const { mainEvent, otherEvents, serverTime, showcaseMode } = await fetchLandingData();

  return (
    <>
      {showcaseMode ? (
        <div
          role="status"
          className="border-b border-accent-violet/40 bg-bg-elevated px-4 py-2 text-center font-mono text-[11px] uppercase tracking-widest text-fg-muted"
        >
          <span className="font-bold text-accent-violet">MODE SHOWCASE</span> · Eksplorasi penuh
          Landing Page, Denah 2D & Arena 3D aktif — hubungkan server API untuk booking & pembayaran
          live.
        </div>
      ) : null}
      <HeroSection event={mainEvent} />
      <CountdownSection targetIso={mainEvent.startAt} initialServerIso={serverTime} />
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
