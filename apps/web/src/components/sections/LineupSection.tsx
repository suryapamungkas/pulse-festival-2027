"use client";

import * as React from "react";
import Image from "next/image";
import { Clock, Disc3, MapPin } from "lucide-react";
import type { ArtistItem } from "@pulse/shared";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface LineupSectionProps {
  artists: ArtistItem[];
}

function ArtistCard({ artist, index }: { artist: ArtistItem; index: number }) {
  const cardRef = React.useRef<HTMLElement>(null);
  const [revealed, setRevealed] = React.useState(false);

  // CSS clip-path reveal driven by IntersectionObserver (A05)
  React.useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <article
      ref={cardRef}
      className="group relative flex w-[84vw] shrink-0 snap-center flex-col border border-border bg-bg-elevated sm:w-[22rem] lg:w-[24rem]"
    >
      <div
        className="clip-reveal relative aspect-[3/4] w-full overflow-hidden bg-surface"
        data-visible={revealed ? "true" : "false"}
      >
        <Image
          src={artist.imageUrl}
          alt={`${artist.name} — ${artist.genre}`}
          width={640}
          height={853}
          loading="lazy"
          fetchPriority="low"
          sizes="(max-width: 640px) 84vw, 384px"
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/20 to-transparent"
        />
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="border border-fg/20 bg-bg/85 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-accent-lime backdrop-blur-sm">
            HARI 0{artist.day}
          </span>
          <span className="border border-border bg-bg/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg backdrop-blur-sm">
            #{String(index + 1).padStart(2, "0")}
          </span>
        </div>
        <div className="absolute inset-x-4 bottom-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent-lime">
            {artist.genre}
          </p>
          <h3 className="mt-1 font-display text-4xl uppercase leading-none tracking-wide text-fg">
            {artist.name}
          </h3>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <p className="text-sm leading-relaxed text-fg-muted">{artist.bio}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted">
          <span className="inline-flex items-center gap-1.5 text-fg">
            <MapPin className="h-3.5 w-3.5 text-accent-pink" aria-hidden="true" />
            {artist.stage}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
            {artist.timeSlot}
          </span>
        </div>
      </div>
    </article>
  );
}

// Desktop horizontal scroll driven by GSAP ScrollTrigger + native CSS sticky runway (A04).
// Avoids GSAP pin-spacer DOM reparenting so Next.js App Router unmounts stay 100% crash-free.
export function LineupSection({ artists }: LineupSectionProps) {
  const sectionRef = React.useRef<HTMLElement>(null);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  React.useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    if (window.innerWidth < 1024) return;
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;

    let cancelled = false;
    let revert: (() => void) | undefined;

    // Code-split GSAP + ScrollTrigger off the initial bundle & skip loading on mobile/reduced-motion
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
      ([{ default: gsap }, { ScrollTrigger }]) => {
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);

        const ctx = gsap.context(() => {
          const getScrollAmount = () => Math.max(0, track.scrollWidth - window.innerWidth + 96);
          if (getScrollAmount() <= 40) return;

          gsap.to(track, {
            x: () => -getScrollAmount(),
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: "bottom bottom",
              scrub: 0.75,
              invalidateOnRefresh: true,
            },
          });
        }, sectionRef);

        revert = () => ctx.revert();
      },
    );

    return () => {
      cancelled = true;
      revert?.();
    };
  }, [reducedMotion, artists.length]);

  return (
    <section
      id="lineup"
      ref={sectionRef}
      aria-labelledby="lineup-heading"
      className={`relative border-b border-border bg-bg ${
        reducedMotion ? "py-20" : "py-20 lg:h-[230vh] lg:py-0"
      }`}
    >
      <div
        className={
          reducedMotion
            ? ""
            : "lg:sticky lg:top-16 lg:flex lg:h-[calc(100dvh-4rem)] lg:flex-col lg:justify-center lg:overflow-hidden"
        }
      >
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
                02 // HEADLINER LINEUP
              </p>
              <h2
                id="lineup-heading"
                className="mt-2 font-display text-[clamp(2.5rem,6vw,5rem)] uppercase leading-[0.92] text-fg"
              >
                BARISAN ARSITEK SUARA
              </h2>
            </div>
            <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-fg-muted">
              <Disc3 className="h-4 w-4 text-accent-violet" aria-hidden="true" />
              <span className="hidden lg:inline">Scroll ke bawah untuk menyusuri lineup</span>
              <span className="lg:hidden">Geser horizontal untuk melihat artis</span>
            </p>
          </div>
        </div>

        <div className="mt-10 w-full overflow-x-auto px-4 pb-4 sm:px-6 lg:overflow-visible lg:px-8">
          <div ref={trackRef} className="flex snap-x snap-mandatory gap-5 lg:w-max lg:snap-none">
            {artists.map((artist, idx) => (
              <ArtistCard key={artist.id} artist={artist} index={idx} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
