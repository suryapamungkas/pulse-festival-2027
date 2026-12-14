"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { Accessibility, ArrowUpRight, Compass, MapPin, Volume2 } from "lucide-react";
import { duration, ease } from "@/lib/motion-tokens";

interface VenueSectionProps {
  venue: string;
  eventSlug: string;
}

const VENUE_SPECS = [
  {
    icon: Volume2,
    label: "AKUSTIK ARENA",
    value: "118 dB Terkalibrasi · 3 Zona Terisolasi",
  },
  {
    icon: Compass,
    label: "AKSES TRANSPORTASI",
    value: "Shuttle KRL Kemayoran & TransJakarta Koridor 14",
  },
  {
    icon: Accessibility,
    label: "RAMAH AKSESIBILITAS",
    value: "Jalur landai penuh + dek pandang kursi roda di VIP & Tribun",
  },
];

export function VenueSection({ venue, eventSlug }: VenueSectionProps) {
  return (
    <section
      id="venue"
      aria-labelledby="venue-heading"
      className="defer-section border-b border-border bg-bg px-4 py-20 sm:px-6 sm:py-28 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-pink">
            04 // ARENA & VENUE
          </p>
          <h2
            id="venue-heading"
            className="mt-2 font-display text-[clamp(2.5rem,5.5vw,4.75rem)] uppercase leading-[0.92] text-fg"
          >
            {venue}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-fg-muted sm:text-base">
            Kompleks beton industrial seluas 18.000 m² yang ditransformasi menjadi katedral suara
            nocturnal. Terhubung dengan koridor cahaya terowongan, zona istirahat teredam, serta
            gerbang check-in QR berkecepatan tinggi.
          </p>

          <dl className="mt-8 space-y-4">
            {VENUE_SPECS.map((spec) => {
              const Icon = spec.icon;
              return (
                <div
                  key={spec.label}
                  className="flex items-start gap-3.5 border border-border bg-bg-elevated p-4"
                >
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent-lime" aria-hidden="true" />
                  <div>
                    <dt className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
                      {spec.label}
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-fg">{spec.value}</dd>
                  </div>
                </div>
              );
            })}
          </dl>

          <div className="mt-8">
            <Link
              href={`/events/${eventSlug}/seats`}
              className="inline-flex min-h-12 items-center gap-2 border border-accent-lime bg-transparent px-6 font-mono text-xs font-bold uppercase tracking-widest text-accent-lime transition-colors hover:bg-accent-lime hover:text-fg-on-accent"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Buka Denah Kursi Interaktif
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: duration.slow, ease: ease.outExpo }}
          className="relative overflow-hidden border border-border bg-surface lg:col-span-7"
        >
          <Image
            src="/images/venue-stage.jpg"
            alt="Interior arena panggung brutalist PULSE Festival 2027 di JIExpo Kemayoran dengan terowongan laser neon"
            width={1280}
            height={720}
            loading="lazy"
            fetchPriority="low"
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="h-auto w-full object-cover"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-bg-elevated px-5 py-3.5 font-mono text-[11px] uppercase tracking-widest text-fg-muted">
            <span>HALL A–C · JIEXPO KEMAYORAN, JAKARTA PUSAT</span>
            <span className="text-accent-lime">-6.1466° S, 106.8456° E</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
