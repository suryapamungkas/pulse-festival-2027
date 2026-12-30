"use client";

import * as React from "react";
import {
  BOOKING_STATUS,
  formatRupiah,
  formatWibDateTime,
  ROLES,
  type AdminOrderRow,
} from "@pulse/shared";
import { apiFetchWithMeta } from "@/lib/api-client";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";

const STATUS_FILTERS = ["ALL", ...Object.values(BOOKING_STATUS)];

function AdminOrdersContent() {
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [orders, setOrders] = React.useState<AdminOrderRow[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const loadOrders = React.useCallback(async (status: string, cursor?: string) => {
    const query = new URLSearchParams({ limit: "20" });
    if (status !== "ALL") query.set("status", status);
    if (cursor) query.set("cursor", cursor);

    const res = await apiFetchWithMeta<AdminOrderRow[], { nextCursor: string | null }>(
      `/admin/orders?${query.toString()}`,
    );
    return res;
  }, []);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    void loadOrders(statusFilter).then((res) => {
      if (!active) return;
      setOrders(res.data);
      setNextCursor(res.meta?.nextCursor ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [statusFilter, loadOrders]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await loadOrders(statusFilter, nextCursor);
      setOrders((prev) => [...prev, ...res.data]);
      setNextCursor(res.meta?.nextCursor ?? null);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            LOG TRANSAKSI REAL-TIME
          </p>
          <h1 className="mt-1 font-display text-5xl uppercase tracking-wide text-fg">
            DAFTAR PESANAN
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-11 cursor-pointer border px-3 font-mono text-[11px] uppercase tracking-wider ${
                statusFilter === st
                  ? "border-accent-lime bg-accent-lime font-bold text-fg-on-accent"
                  : "border-border bg-bg-elevated text-fg-muted hover:text-fg"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto border border-border bg-bg-elevated">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <caption className="visually-hidden">Daftar pesanan tiket dan status pembayaran</caption>
          <thead>
            <tr className="border-b border-border bg-bg text-fg-muted">
              <th scope="col" className="px-4 py-3">
                BOOKING ID
              </th>
              <th scope="col" className="px-4 py-3">
                PEMBELI
              </th>
              <th scope="col" className="px-4 py-3">
                FILM / JADWAL
              </th>
              <th scope="col" className="px-4 py-3">
                KURSI
              </th>
              <th scope="col" className="px-4 py-3">
                TOTAL
              </th>
              <th scope="col" className="px-4 py-3">
                STATUS
              </th>
              <th scope="col" className="px-4 py-3">
                WAKTU (WIB)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-fg-muted">
                  Memuat daftar pesanan...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-fg-muted">
                  Tidak ada pesanan untuk filter status ini.
                </td>
              </tr>
            ) : (
              orders.map((row) => (
                <tr key={row.id} className="hover:bg-surface/40">
                  <td className="px-4 py-3 font-bold text-fg">{row.id.slice(-10)}</td>
                  <td className="px-4 py-3">
                    <div className="text-fg">{row.user.name}</div>
                    <div className="text-[10px] text-fg-muted">{row.user.email}</div>
                  </td>
                  <td className="px-4 py-3 text-fg">{row.event.title}</td>
                  <td className="px-4 py-3 text-fg">{row.seatCount}</td>
                  <td className="px-4 py-3 font-bold text-accent-lime">
                    {formatRupiah(row.total)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block border px-2 py-0.5 text-[10px] uppercase ${
                        row.status === BOOKING_STATUS.PAID
                          ? "border-success/50 bg-success/10 text-success"
                          : row.status === BOOKING_STATUS.PENDING
                            ? "border-warning/50 bg-warning/10 text-warning"
                            : "border-danger/50 bg-danger/10 text-danger"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{formatWibDateTime(row.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {nextCursor ? (
        <div className="flex justify-center">
          <Button type="button" variant="outline" loading={loadingMore} onClick={handleLoadMore}>
            Muat Lebih Banyak
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <AdminShell allowedRoles={[ROLES.ADMIN]}>
      <AdminOrdersContent />
    </AdminShell>
  );
}
