"use client";

import * as React from "react";
import Link from "next/link";
import { Box, Calendar, Clock, Film, MapPin } from "lucide-react";
import { ROLES, type AdminShowtimeItem, type City } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { AdminShell } from "@/components/admin/AdminShell";

function AdminShowtimesContent() {
  const [showtimes, setShowtimes] = React.useState<AdminShowtimeItem[]>([]);
  const [cityFilter, setCityFilter] = React.useState<"all" | City>("all");
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    void apiFetch<AdminShowtimeItem[]>("/admin/showtimes")
      .then((list) => {
        if (active) setShowtimes(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = React.useMemo(
    () => (cityFilter === "all" ? showtimes : showtimes.filter((st) => st.city === cityFilter)),
    [showtimes, cityFilter],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            OPERASIONAL STUDIO PULSE CINEMA
          </p>
          <h1 className="mt-1 font-display text-5xl uppercase tracking-wide text-fg">
            JADWAL STUDIO ({filtered.length})
          </h1>
        </div>

        <div role="group" aria-label="Filter kota jadwal" className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "Semua Kota" },
              { id: "surabaya", label: "Surabaya" },
              { id: "jakarta", label: "Jakarta" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={cityFilter === opt.id}
              onClick={() => setCityFilter(opt.id)}
              className={`min-h-11 cursor-pointer border px-3.5 font-mono text-xs uppercase tracking-wider ${
                cityFilter === opt.id
                  ? "border-accent-lime bg-accent-lime font-bold text-fg-on-accent"
                  : "border-border bg-bg-elevated text-fg-muted hover:text-fg"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center font-mono text-xs uppercase tracking-widest text-fg-muted">
          Memuat jadwal tayang studio...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((st) => {
            const pct = st.totalSeats > 0 ? Math.round((st.soldSeats / st.totalSeats) * 100) : 0;
            return (
              <article
                key={st.id}
                className="flex flex-col justify-between border border-border bg-bg-elevated p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-accent-lime">
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      {st.studioType === "premiere" ? "Premiere" : "Reguler"} · {st.studioName}
                    </span>
                    <span className="border border-border bg-bg px-2 py-0.5 font-mono text-[11px] font-bold text-fg">
                      {st.ageRating}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-3xl uppercase tracking-wide text-fg">
                    {st.movieTitle}
                  </h2>

                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-fg-muted">
                    <span className="inline-flex items-center gap-1 text-fg">
                      <MapPin className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
                      {st.cinemaName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {st.dateWib}
                    </span>
                    <span className="inline-flex items-center gap-1 text-accent-lime">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {st.timeWib}
                    </span>
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <div className="font-mono text-xs text-fg-muted">
                    Terjual{" "}
                    <strong className="text-fg">
                      {st.soldSeats} / {st.totalSeats}
                    </strong>{" "}
                    ({pct}%) · {st.bookingsCount} booking
                  </div>

                  <Link
                    href={`/showtimes/${st.id}/seats`}
                    className="inline-flex min-h-11 items-center gap-1.5 border border-accent-lime/70 bg-accent-lime/10 px-3.5 font-mono text-[11px] font-bold uppercase tracking-wider text-accent-lime hover:bg-accent-lime hover:text-fg-on-accent"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    Buka Studio 3D
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminShowtimesPage() {
  return (
    <AdminShell allowedRoles={[ROLES.ADMIN]}>
      <AdminShowtimesContent />
    </AdminShell>
  );
}
