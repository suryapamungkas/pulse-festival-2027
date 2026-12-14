"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { Calendar, Clock, MapPin, Radio, Ticket, Users } from "lucide-react";
import {
  formatRupiah,
  formatWibDate,
  formatWibTime,
  type EventDetail,
  type SectionSummary,
} from "@pulse/shared";
import { useSeatSocket } from "@/hooks/useSeatSocket";
import { TiltCard } from "@/components/motion/TiltCard";
import { duration, ease } from "@/lib/motion-tokens";

interface EventDetailClientProps {
  event: EventDetail;
  showcaseMode?: boolean;
}

export function EventDetailClient({ event, showcaseMode = false }: EventDetailClientProps) {
  const [sections, setSections] = React.useState<SectionSummary[]>(event.sections);
  const [liveStatus, setLiveStatus] = React.useState<"connected" | "reconnecting" | "polling">(
    "reconnecting",
  );

  // Real-time quota updates without refresh (AGENTS.md 7.2 AC); disabled in offline Showcase mode
  useSeatSocket({
    eventId: showcaseMode ? null : event.id,
    onConnectionChange: setLiveStatus,
    onQuotaUpdated: (payload) => {
      setSections((prev) =>
        prev.map((sec) =>
          sec.id === payload.sectionId ? { ...sec, availableSeats: payload.remaining } : sec,
        ),
      );
    },
  });

  const remainingTotal = sections.reduce((sum, s) => sum + s.availableSeats, 0);

  return (
    <div className="min-h-dvh bg-bg pb-24">
      {/* Event Hero Banner — LCP candidate with fetchPriority="high" & priority (modern-web-guidance) */}
      <section className="relative border-b border-border bg-bg-elevated">
        <div className="relative h-[46dvh] min-h-80 w-full overflow-hidden">
          <Image
            src={event.bannerUrl || "/images/event-banner.jpg"}
            alt={event.title}
            fill
            priority
            fetchPriority="high"
            sizes="100vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-bg via-bg/55 to-bg/20"
          />
        </div>

        <div className="relative z-10 mx-auto -mt-32 max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
          <div
            className={`inline-flex items-center gap-2 border bg-bg/90 px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest backdrop-blur-sm ${
              showcaseMode
                ? "border-accent-violet/60 text-accent-violet"
                : "border-accent-lime/50 text-accent-lime"
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 ${!showcaseMode && liveStatus === "connected" ? "animate-pulse" : ""}`}
              aria-hidden="true"
            />
            <span>
              {showcaseMode
                ? "MODE SHOWCASE · KUOTA STATIS"
                : liveStatus === "connected"
                  ? "KUOTA REAL-TIME AKTIF"
                  : "MENYAMBUNGKAN PEMBARUAN KUOTA..."}
            </span>
          </div>

          <h1 className="mt-4 font-display text-[clamp(2.75rem,7vw,6rem)] uppercase leading-[0.9] text-fg">
            {event.title}
          </h1>

          <div className="mt-5 flex flex-wrap gap-3 font-mono text-xs uppercase tracking-wider text-fg">
            <span className="inline-flex items-center gap-2 border border-border bg-bg-elevated px-3.5 py-2">
              <Calendar className="h-4 w-4 text-accent-lime" aria-hidden="true" />
              {formatWibDate(event.startAt)} — {formatWibDate(event.endAt)}
            </span>
            <span className="inline-flex items-center gap-2 border border-border bg-bg-elevated px-3.5 py-2">
              <Clock className="h-4 w-4 text-accent-violet" aria-hidden="true" />
              Mulai {formatWibTime(event.startAt)}
            </span>
            <span className="inline-flex items-center gap-2 border border-border bg-bg-elevated px-3.5 py-2">
              <MapPin className="h-4 w-4 text-accent-pink" aria-hidden="true" />
              {event.venue}
            </span>
            <span className="inline-flex items-center gap-2 border border-accent-lime/40 bg-accent-lime/10 px-3.5 py-2 text-accent-lime">
              <Users className="h-4 w-4" aria-hidden="true" />
              {remainingTotal.toLocaleString("id-ID")} Kursi Tersedia
            </span>
          </div>

          <p className="mt-6 max-w-3xl text-base leading-relaxed text-fg-muted">
            {event.description}
          </p>
        </div>
      </section>

      {/* Ticket Categories with 3D Tilt (A06) */}
      <section
        aria-labelledby="categories-heading"
        className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
              PILIH KATEGORI TIKET
            </p>
            <h2
              id="categories-heading"
              className="mt-2 font-display text-4xl uppercase tracking-wide text-fg sm:text-5xl"
            >
              ZONA & HARGA RESMI
            </h2>
          </div>

          <Link
            href={`/events/${event.slug}/seats`}
            className="inline-flex min-h-12 items-center gap-2 border border-accent-lime bg-accent-lime px-6 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            Buka Semua Denah Kursi
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {sections.map((section, idx) => {
            const soldOut = section.availableSeats <= 0;
            const availPct =
              section.totalSeats > 0
                ? Math.round((section.availableSeats / section.totalSeats) * 100)
                : 0;

            return (
              <motion.div
                key={section.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: duration.base, ease: ease.outExpo, delay: idx * 0.05 }}
              >
                <TiltCard className="h-full">
                  <div className="flex h-full flex-col justify-between border border-border bg-bg-elevated p-6 transition-colors hover:border-accent-lime">
                    <div>
                      <div className="flex items-center justify-between">
                        <span
                          className="h-3.5 w-3.5 border border-fg/20"
                          style={{ backgroundColor: section.color }}
                          aria-hidden="true"
                        />
                        <span
                          aria-live="polite"
                          className={`font-mono text-xs font-bold uppercase tracking-wider ${
                            soldOut
                              ? "text-danger"
                              : section.availableSeats < 40
                                ? "text-warning"
                                : "text-success"
                          }`}
                        >
                          {soldOut ? "HABIS" : `${section.availableSeats} SISA`}
                        </span>
                      </div>

                      <h3 className="mt-4 font-display text-3xl uppercase tracking-wide text-fg">
                        {section.name}
                      </h3>
                      <p className="mt-2 font-mono text-2xl font-bold text-accent-lime">
                        {formatRupiah(section.price)}
                      </p>

                      <div className="mt-4 space-y-1.5 font-mono text-[11px] text-fg-muted">
                        <div className="flex justify-between">
                          <span>Kapasitas</span>
                          <span className="text-fg">{section.totalSeats} kursi</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Tersedia</span>
                          <span className="text-fg">{availPct}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 border-t border-border pt-4">
                      <Link
                        href={`/events/${event.slug}/seats?section=${section.id}`}
                        aria-disabled={soldOut}
                        className={`inline-flex min-h-11 w-full items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-widest transition-colors ${
                          soldOut
                            ? "pointer-events-none border border-border bg-surface text-fg-muted"
                            : "border border-accent-lime bg-accent-lime text-fg-on-accent hover:brightness-110"
                        }`}
                      >
                        <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                        {soldOut ? "Terjual Habis" : `Pilih Kursi ${section.name}`}
                      </Link>
                    </div>
                  </div>
                </TiltCard>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Event Schedule Preview */}
      {event.schedules.length > 0 ? (
        <section
          aria-labelledby="event-schedule-heading"
          className="mx-auto mt-20 max-w-7xl px-4 sm:px-6 lg:px-8"
        >
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-violet">
            JADWAL PENAMPILAN
          </p>
          <h2
            id="event-schedule-heading"
            className="mt-2 font-display text-4xl uppercase tracking-wide text-fg"
          >
            TIMETABLE RESMI
          </h2>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {event.schedules.map((slot) => (
              <div key={slot.id} className="border border-border bg-bg-elevated p-5">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-fg-muted">
                  <span>{slot.dateLabel}</span>
                  <span className="text-accent-lime">
                    {slot.startTime}–{slot.endTime}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-2xl uppercase tracking-wide text-fg">
                  {slot.artistName}
                </h3>
                <p className="mt-1 text-xs text-fg-muted">{slot.genre}</p>
                <p className="mt-3 font-mono text-[11px] uppercase tracking-widest text-accent-pink">
                  {slot.stage}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
