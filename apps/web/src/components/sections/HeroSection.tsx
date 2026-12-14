"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowDownRight, Calendar, MapPin, Radio, Ticket } from "lucide-react";
import { formatRupiah, type EventDetail } from "@pulse/shared";
import { duration, ease, spring } from "@/lib/motion-tokens";
import { HeroTitleReveal } from "@/components/motion/HeroTitleReveal";

// Lazy-load WebGL shader chunk so initial route JS stays under 200 KB budget (AGENTS.md 6.1)
const HeroShader = dynamic(
  () => import("@/components/webgl/HeroShader").then((mod) => mod.HeroShader),
  {
    ssr: false,
    loading: () => <div aria-hidden="true" className="pulse-hero-fallback absolute inset-0" />,
  },
);

interface HeroSectionProps {
  event: EventDetail;
}

export function HeroSection({ event }: HeroSectionProps) {
  return (
    <section className="relative flex min-h-[calc(100dvh-4rem)] w-full flex-col justify-between overflow-hidden border-b border-border px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <HeroShader />
      <div
        className="pulse-grid-bg pointer-events-none absolute inset-0 opacity-60"
        aria-hidden="true"
      />

      {/* Top telemetry bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 border-b border-fg/15 pb-4 font-mono text-[11px] uppercase tracking-widest text-fg-muted">
        <div className="flex items-center gap-2 text-accent-lime">
          <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
          <span>EDISI JAKARTA · 60 JAM AUDIO-VISUAL</span>
        </div>
        <div className="flex items-center gap-4">
          <span>
            SISA KUOTA:{" "}
            <strong className="text-fg">
              {event.remainingSeats.toLocaleString("id-ID")} /{" "}
              {event.totalSeats.toLocaleString("id-ID")}
            </strong>
          </span>
          <span className="hidden sm:inline">MULAI {formatRupiah(event.minPrice)}</span>
        </div>
      </div>

      {/* Main monumental hero display */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-7xl flex-col gap-6 py-6 sm:py-10">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs uppercase tracking-widest text-fg">
          <span className="inline-flex items-center gap-2 border border-accent-lime/50 bg-bg/75 px-3 py-1.5 backdrop-blur-sm">
            <Calendar className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
            14–16 AGUSTUS 2027
          </span>
          <span className="inline-flex items-center gap-2 border border-border bg-bg/75 px-3 py-1.5 backdrop-blur-sm">
            <MapPin className="h-3.5 w-3.5 text-accent-pink" aria-hidden="true" />
            {event.venue}
          </span>
        </div>

        <HeroTitleReveal
          lines={["PULSE", "FESTIVAL 2027"]}
          className="font-display text-[clamp(3.25rem,11.5vw,9.75rem)] uppercase leading-[0.88] tracking-tight text-fg drop-shadow-[0_12px_48px_rgba(0,0,0,0.65)]"
        />

        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: duration.slow, ease: ease.outExpo, delay: 0.32 }}
          className="max-w-2xl text-sm leading-relaxed text-fg/85 sm:text-base lg:text-lg"
        >
          {event.description}
        </motion.p>

        {/* Primary CTA visible within first viewport at 360px and 1440px (AGENTS.md 7.1 AC) */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: duration.slow, ease: ease.outExpo, delay: 0.42 }}
          className="flex flex-wrap items-center gap-3 pt-1"
        >
          <motion.div
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={spring.snappy}
          >
            <Link
              href={`/events/${event.slug}/seats`}
              className="inline-flex min-h-13 items-center gap-3 border-2 border-accent-lime bg-accent-lime px-7 font-mono text-sm font-bold uppercase tracking-widest text-fg-on-accent shadow-[0_0_32px_var(--glow-lime)] transition-all hover:brightness-110"
            >
              <Ticket className="h-4 w-4" aria-hidden="true" />
              Beli Tiket
            </Link>
          </motion.div>

          <Link
            href="#lineup"
            className="inline-flex min-h-13 items-center gap-2 border border-fg/30 bg-bg/70 px-6 font-mono text-xs uppercase tracking-widest text-fg backdrop-blur-sm transition-colors hover:border-accent-lime hover:text-accent-lime"
          >
            Jelajahi Lineup
            <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href={`/events/${event.slug}`}
            className="inline-flex min-h-13 items-center px-4 font-mono text-xs uppercase tracking-widest text-fg-muted underline decoration-border underline-offset-4 transition-colors hover:text-accent-lime"
          >
            Detail Event
          </Link>
        </motion.div>
      </div>

      {/* Bottom architectural metadata strip */}
      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-2 gap-4 border-t border-fg/15 pt-4 font-mono text-[11px] uppercase tracking-widest text-fg-muted sm:grid-cols-4">
        <div>
          <span className="block text-fg/50">PANGGUNG</span>
          <strong className="text-fg">3 ARENA MONOLIT</strong>
        </div>
        <div>
          <span className="block text-fg/50">KAPASITAS KURSI</span>
          <strong className="text-fg">{event.totalSeats.toLocaleString("id-ID")} REAL-TIME</strong>
        </div>
        <div>
          <span className="block text-fg/50">KEAMANAN TIKET</span>
          <strong className="text-accent-lime">HMAC-SHA256 QR</strong>
        </div>
        <div>
          <span className="block text-fg/50">HOLD CHECKOUT</span>
          <strong className="text-fg">10 MENIT ATOMIK</strong>
        </div>
      </div>
    </section>
  );
}
