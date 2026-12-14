"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ticket } from "lucide-react";
import { formatWibDate, type TicketItem } from "@pulse/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth-store";
import { TicketCard } from "@/components/ticket/TicketCard";

export default function MyTicketsPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  const [tickets, setTickets] = React.useState<TicketItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!initialized) return;
    if (!user) {
      router.push("/login?redirect=/account/tickets");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<TicketItem[]>("/tickets/me");
        if (!cancelled) setTickets(data);
      } catch (err) {
        if (err instanceof ApiClientError && err.code === "UNAUTHENTICATED") {
          router.push("/login?redirect=/account/tickets");
          return;
        }
        if (!cancelled) setError(err instanceof Error ? err.message : "Gagal memuat tiket.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialized, user, router]);

  // Group tickets by event, ordered by event start date (AGENTS.md 7.5 AC)
  const grouped = React.useMemo(() => {
    const map = new Map<
      string,
      { eventId: string; title: string; venue: string; startAt: string; items: TicketItem[] }
    >();
    for (const t of tickets) {
      const existing = map.get(t.eventId);
      if (existing) {
        existing.items.push(t);
      } else {
        map.set(t.eventId, {
          eventId: t.eventId,
          title: t.eventTitle,
          venue: t.eventVenue,
          startAt: t.eventStartAt,
          items: [t],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  }, [tickets]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            DOMPET TIKET DIGITAL
          </p>
          <h1 className="mt-2 font-display text-5xl uppercase tracking-wide text-fg">TIKET SAYA</h1>
        </div>
        <Link
          href="/events/pulse-festival-2027/seats"
          className="inline-flex min-h-11 items-center gap-2 border border-accent-lime bg-accent-lime px-5 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
        >
          <Ticket className="h-4 w-4" aria-hidden="true" />
          Pesan Tiket Lagi
        </Link>
      </div>

      {loading ? (
        <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-fg-muted">
          Memuat daftar tiket Anda...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-8 border border-danger/50 bg-danger/10 p-6 text-sm text-danger"
        >
          {error}
        </div>
      ) : grouped.length === 0 ? (
        <div className="mt-10 border border-dashed border-border bg-bg-elevated p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-fg-muted" aria-hidden="true" />
          <h2 className="mt-4 font-display text-3xl uppercase text-fg">BELUM ADA TIKET AKTIF</h2>
          <p className="mt-2 text-sm text-fg-muted">
            Pilih kursi favorit Anda di denah interaktif PULSE Festival 2027.
          </p>
          <Link
            href="/events/pulse-festival-2027/seats"
            className="mt-6 inline-flex min-h-11 items-center border border-accent-lime bg-accent-lime px-6 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
          >
            Jelajahi Denah Kursi
          </Link>
        </div>
      ) : (
        <div className="mt-10 space-y-12">
          {grouped.map((group) => (
            <section key={group.eventId} aria-labelledby={`evt-group-${group.eventId}`}>
              <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id={`evt-group-${group.eventId}`}
                  className="font-display text-3xl uppercase tracking-wide text-fg"
                >
                  {group.title}
                </h2>
                <p className="font-mono text-xs uppercase tracking-widest text-fg-muted">
                  {formatWibDate(group.startAt)} · {group.venue} ({group.items.length} tiket)
                </p>
              </div>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {group.items.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
