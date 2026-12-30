"use client";

import * as React from "react";
import { animate, motion } from "motion/react";
import { AlertTriangle, BarChart3, CheckCircle2, CreditCard, Ticket, Users } from "lucide-react";
import { formatRupiah, ROLES, type AdminShowtimeItem, type SalesAggregate } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { duration, ease } from "@/lib/motion-tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { AdminShell } from "@/components/admin/AdminShell";

function AnimatedNumber({ value, format }: { value: number; format?: (n: number) => string }) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = React.useState(reducedMotion ? value : 0);

  React.useEffect(() => {
    if (reducedMotion) {
      setDisplay(value);
      return;
    }
    const controls = animate(0, value, {
      duration: duration.cinematic,
      ease: ease.outExpo,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, reducedMotion]);

  return <span>{format ? format(display) : display.toLocaleString("id-ID")}</span>;
}

function AdminDashboardContent() {
  const reducedMotion = useReducedMotion();
  const [showtimes, setShowtimes] = React.useState<AdminShowtimeItem[]>([]);
  const [selectedEventId, setSelectedEventId] = React.useState<string>("");
  const [sales, setSales] = React.useState<SalesAggregate | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await apiFetch<AdminShowtimeItem[]>("/admin/showtimes");
        if (!active) return;
        setShowtimes(list);
        if (list[0]) {
          setSelectedEventId(list[0].eventId);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!selectedEventId) return;
    let active = true;
    (async () => {
      const data = await apiFetch<SalesAggregate>(`/admin/showtimes/${selectedEventId}/sales`);
      if (active) setSales(data);
    })();
    return () => {
      active = false;
    };
  }, [selectedEventId]);

  const maxSectionRevenue = Math.max(1, ...(sales?.sections.map((s) => s.revenue) ?? [1]));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            ANALYTICS & PENJUALAN
          </p>
          <h1 className="mt-1 font-display text-5xl uppercase tracking-wide text-fg">
            DASHBOARD ADMIN
          </h1>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="admin-showtime-select"
            className="font-mono text-[10px] uppercase tracking-widest text-fg-muted"
          >
            Pilih Jadwal Tayang
          </label>
          <select
            id="admin-showtime-select"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="min-h-11 max-w-full border border-border bg-bg-elevated px-3.5 font-mono text-xs text-fg"
          >
            {showtimes.map((st) => (
              <option key={st.id} value={st.eventId}>
                {st.movieTitle} ({st.ageRating}) · {st.cinemaName} · {st.studioName} · {st.dateWib}{" "}
                {st.timeWib}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Redis degraded banner (AGENTS.md 10.7) */}
      {sales?.redisDegraded ? (
        <div
          role="alert"
          className="flex items-center gap-3 border border-warning bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            <strong>Mode Terbatas:</strong> Redis sedang tidak tersedia. Penguncian kursi otomatis
            beralih ke PostgreSQL row locks (`FOR UPDATE SKIP LOCKED`).
          </span>
        </div>
      ) : null}

      {loading || !sales ? (
        <div className="py-16 text-center font-mono text-xs uppercase tracking-widest text-fg-muted">
          Memuat metrik penjualan...
        </div>
      ) : (
        <>
          {/* Animated KPI Cards (A12) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-border bg-bg-elevated p-5">
              <div className="flex items-center justify-between text-fg-muted">
                <span className="font-mono text-[11px] uppercase tracking-widest">
                  TOTAL PENDAPATAN
                </span>
                <CreditCard className="h-4 w-4 text-accent-lime" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-accent-lime">
                <AnimatedNumber value={sales.totalRevenue} format={formatRupiah} />
              </p>
              <p className="mt-1 font-mono text-[11px] text-fg-muted">
                {sales.totalPaidBookings} transaksi lunas
              </p>
            </div>

            <div className="border border-border bg-bg-elevated p-5">
              <div className="flex items-center justify-between text-fg-muted">
                <span className="font-mono text-[11px] uppercase tracking-widest">
                  TIKET TERJUAL
                </span>
                <Ticket className="h-4 w-4 text-accent-violet" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-fg">
                <AnimatedNumber value={sales.totalTicketsSold} />
              </p>
              <p className="mt-1 font-mono text-[11px] text-fg-muted">
                dari {sales.totalSeats.toLocaleString("id-ID")} kapasitas kursi
              </p>
            </div>

            <div className="border border-border bg-bg-elevated p-5">
              <div className="flex items-center justify-between text-fg-muted">
                <span className="font-mono text-[11px] uppercase tracking-widest">
                  CHECK-IN GERBANG
                </span>
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-success">
                <AnimatedNumber value={sales.totalCheckedIn} />
              </p>
              <p className="mt-1 font-mono text-[11px] text-fg-muted">tiket sudah dipindai masuk</p>
            </div>

            <div className="border border-border bg-bg-elevated p-5">
              <div className="flex items-center justify-between text-fg-muted">
                <span className="font-mono text-[11px] uppercase tracking-widest">
                  TINGKAT OKUPANSI
                </span>
                <Users className="h-4 w-4 text-accent-pink" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-fg">
                <AnimatedNumber
                  value={
                    sales.totalSeats > 0
                      ? Math.round((sales.totalTicketsSold / sales.totalSeats) * 100)
                      : 0
                  }
                  format={(n) => `${n}%`}
                />
              </p>
              <p className="mt-1 font-mono text-[11px] text-fg-muted">real-time terverifikasi</p>
            </div>
          </div>

          {/* Animated Growing SVG Bar Chart per Section (A12) + Semantic Table Alternative */}
          <div className="grid gap-6 lg:grid-cols-12">
            <figure className="border border-border bg-bg-elevated p-6 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl uppercase tracking-wide text-fg">
                  PENDAPATAN PER KATEGORI KURSI
                </h2>
                <BarChart3 className="h-5 w-5 text-accent-lime" aria-hidden="true" />
              </div>

              <div className="mt-6 space-y-5">
                {sales.sections.map((sec, idx) => {
                  const ratio = sec.revenue / maxSectionRevenue;
                  return (
                    <div key={sec.sectionId}>
                      <div className="flex items-center justify-between font-mono text-xs">
                        <span className="font-bold text-fg">{sec.name}</span>
                        <span className="text-accent-lime">{formatRupiah(sec.revenue)}</span>
                      </div>
                      <div className="mt-2 h-6 w-full overflow-hidden border border-border bg-bg">
                        <motion.div
                          initial={
                            reducedMotion ? { scaleX: Math.max(0.02, ratio) } : { scaleX: 0 }
                          }
                          animate={{ scaleX: Math.max(0.02, ratio) }}
                          transition={{
                            duration: duration.slow,
                            ease: ease.outExpo,
                            delay: idx * 0.08,
                          }}
                          style={{
                            transformOrigin: "left",
                            backgroundColor: sec.color,
                          }}
                          className="h-full w-full"
                        />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-fg-muted">
                        Terjual {sec.soldSeats} · Hold {sec.heldSeats} · Total {sec.totalSeats}{" "}
                        kursi
                      </p>
                    </div>
                  );
                })}
              </div>
              <figcaption className="mt-4 font-mono text-[11px] text-fg-muted">
                Grafik batang pertumbuhan pendapatan berdasarkan transaksi lunas per zona.
              </figcaption>
            </figure>

            {/* Semantic Table Alternative for Accessibility */}
            <div className="overflow-x-auto border border-border bg-bg-elevated p-6 lg:col-span-6">
              <h2 className="font-display text-2xl uppercase tracking-wide text-fg">
                RINCIAN KUOTA & PENDAPATAN
              </h2>
              <table className="mt-5 w-full border-collapse text-left font-mono text-xs">
                <caption className="visually-hidden">
                  Tabel rincian penjualan dan kuota kursi per section
                </caption>
                <thead>
                  <tr className="border-b border-border text-fg-muted">
                    <th scope="col" className="py-2.5 pr-3">
                      KATEGORI
                    </th>
                    <th scope="col" className="py-2.5 pr-3">
                      HARGA
                    </th>
                    <th scope="col" className="py-2.5 pr-3">
                      TERJUAL
                    </th>
                    <th scope="col" className="py-2.5 text-right">
                      PENDAPATAN
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sales.sections.map((sec) => (
                    <tr key={sec.sectionId}>
                      <th scope="row" className="py-3 pr-3 font-bold text-fg">
                        {sec.name}
                      </th>
                      <td className="py-3 pr-3 text-fg-muted">{formatRupiah(sec.price)}</td>
                      <td className="py-3 pr-3 text-fg">
                        {sec.soldSeats} / {sec.totalSeats}
                      </td>
                      <td className="py-3 text-right font-bold text-accent-lime">
                        {formatRupiah(sec.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <AdminShell allowedRoles={[ROLES.ADMIN]}>
      <AdminDashboardContent />
    </AdminShell>
  );
}
