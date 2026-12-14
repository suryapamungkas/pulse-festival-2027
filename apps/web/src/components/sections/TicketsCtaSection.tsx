"use client";

import Link from "next/link";
import { ArrowRight, Sparkles, Ticket } from "lucide-react";
import { formatRupiah, type EventDetail, type EventSummary } from "@pulse/shared";
import { TiltCard } from "@/components/motion/TiltCard";

interface TicketsCtaSectionProps {
  event: EventDetail;
  otherEvents: EventSummary[];
}

export function TicketsCtaSection({ event, otherEvents }: TicketsCtaSectionProps) {
  return (
    <section
      id="tiket"
      aria-labelledby="tickets-heading"
      className="defer-section border-b border-border bg-bg-elevated/40 px-4 py-20 sm:px-6 sm:py-28 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
              05 // KATEGORI TIKET LIVE
            </p>
            <h2
              id="tickets-heading"
              className="mt-2 font-display text-[clamp(2.5rem,6vw,5rem)] uppercase leading-[0.92] text-fg"
            >
              AMANKAN KURSIMU SEKARANG
            </h2>
          </div>
          <p className="max-w-md text-sm text-fg-muted">
            Semua harga dalam Rupiah bulat dihitung langsung oleh server. Maksimal 6 kursi per
            pemesanan dengan penguncian real-time 10 menit.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {event.sections.map((section) => {
            const soldRatio =
              section.totalSeats > 0
                ? Math.round(((section.soldSeats + section.heldSeats) / section.totalSeats) * 100)
                : 0;
            const soldOut = section.availableSeats === 0;

            return (
              <TiltCard key={section.id} className="h-full">
                <div className="group flex h-full flex-col justify-between border border-border bg-bg p-6 transition-colors hover:border-accent-lime">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-block h-3 w-3 shrink-0"
                        style={{ backgroundColor: section.color }}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
                        {soldOut ? "HABIS" : `${section.availableSeats} TERSISA`}
                      </span>
                    </div>

                    <h3 className="mt-4 font-display text-3xl uppercase tracking-wide text-fg">
                      {section.name}
                    </h3>
                    <p className="mt-2 font-mono text-2xl font-bold text-accent-lime">
                      {formatRupiah(section.price)}
                    </p>

                    <div className="mt-5">
                      <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                        <span>TERISI {soldRatio}%</span>
                        <span>TOTAL {section.totalSeats} KURSI</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-surface">
                        <div
                          className="h-full transition-transform duration-500 origin-left"
                          style={{
                            transform: `scaleX(${Math.max(0.03, soldRatio / 100)})`,
                            backgroundColor: section.color,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-border">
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
                      {soldOut ? "Kursi Penuh" : "Pilih Kursi"}
                    </Link>
                  </div>
                </div>
              </TiltCard>
            );
          })}
        </div>

        {otherEvents.length > 0 ? (
          <div className="mt-12 border border-border bg-bg p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Sparkles className="h-5 w-5 text-accent-pink" aria-hidden="true" />
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-accent-pink">
                    SIDE EVENT TERSEDIA
                  </p>
                  <h3 className="font-display text-2xl uppercase tracking-wide text-fg">
                    {otherEvents[0]!.title}
                  </h3>
                </div>
              </div>
              <Link
                href={`/events/${otherEvents[0]!.slug}`}
                className="inline-flex min-h-11 items-center gap-2 border border-border px-5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-accent-pink hover:text-accent-pink"
              >
                Lihat Detail Event
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
