"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { formatRupiah, ROLES } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { useToastStore } from "@/stores/toast-store";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface SectionResponse {
  event: { id: string; title: string; slug: string };
  sections: Array<{
    id: string;
    name: string;
    price: number;
    color: string;
    totalSeats: number;
  }>;
}

function AdminSectionsContent() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const pushToast = useToastStore((s) => s.push);

  const [data, setData] = React.useState<SectionResponse | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [form, setForm] = React.useState({
    name: "",
    price: "950000",
    color: "#C6FF3D",
    rows: "5",
    seatsPerRow: "20",
  });

  const load = React.useCallback(async () => {
    const res = await apiFetch<SectionResponse>(`/admin/events/${eventId}/sections`);
    setData(res);
  }, [eventId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch(`/admin/events/${eventId}/sections`, {
        method: "POST",
        body: {
          name: form.name.trim(),
          price: Number(form.price),
          color: form.color,
          rows: Number(form.rows),
          seatsPerRow: Number(form.seatsPerRow),
        },
      });
      setForm({ name: "", price: "950000", color: "#C6FF3D", rows: "5", seatsPerRow: "20" });
      pushToast({ variant: "success", title: "Section & tata letak kursi ditambahkan" });
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal menambah section",
        description: err instanceof Error ? err.message : "Periksa input Anda.",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleUpdatePrice = async (sectionId: string, currentPrice: number) => {
    const raw = window.prompt(
      "Masukkan harga baru dalam Rupiah (bilangan bulat):",
      String(currentPrice),
    );
    if (!raw) return;
    const price = Number(raw);
    if (!Number.isInteger(price) || price < 10000) {
      pushToast({ variant: "error", title: "Harga harus bilangan bulat minimal Rp 10.000" });
      return;
    }
    try {
      await apiFetch(`/admin/events/${eventId}/sections/${sectionId}`, {
        method: "PATCH",
        body: { price },
      });
      pushToast({ variant: "success", title: "Harga section diperbarui" });
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal memperbarui harga",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    }
  };

  const handleDelete = async (sectionId: string) => {
    try {
      await apiFetch(`/admin/events/${eventId}/sections/${sectionId}`, { method: "DELETE" });
      pushToast({ variant: "info", title: "Section dihapus" });
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal menghapus section",
        description: err instanceof Error ? err.message : "Section memiliki kursi terjual.",
      });
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/admin/events"
          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-fg-muted hover:text-accent-lime"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Kembali ke Daftar Event
        </Link>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide text-fg">
          SECTION & KURSI · {data?.event.title ?? "..."}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {data?.sections.map((sec) => (
            <div
              key={sec.id}
              className="flex flex-wrap items-center justify-between gap-4 border border-border bg-bg-elevated p-5"
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-6 w-6 shrink-0 border border-fg/20"
                  style={{ backgroundColor: sec.color }}
                  aria-hidden="true"
                />
                <div>
                  <h2 className="font-display text-2xl uppercase tracking-wide text-fg">
                    {sec.name}
                  </h2>
                  <p className="font-mono text-xs text-fg-muted">
                    <strong className="text-accent-lime">{formatRupiah(sec.price)}</strong> ·{" "}
                    {sec.totalSeats} kursi
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleUpdatePrice(sec.id, sec.price)}
                >
                  Ubah Harga
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => handleDelete(sec.id)}
                  aria-label={`Hapus section ${sec.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddSection}
          className="space-y-4 border border-border bg-bg-elevated p-6 lg:col-span-5"
        >
          <h2 className="font-display text-2xl uppercase tracking-wide text-fg">
            TAMBAH SECTION BARU
          </h2>
          <Input
            label="Nama Section"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
          <Input
            label="Harga (Rupiah Bulat)"
            type="number"
            min={10000}
            step={1000}
            required
            value={form.price}
            onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Jumlah Baris"
              type="number"
              min={1}
              max={40}
              required
              value={form.rows}
              onChange={(e) => setForm((f) => ({ ...f, rows: e.target.value }))}
            />
            <Input
              label="Kursi per Baris"
              type="number"
              min={1}
              max={60}
              required
              value={form.seatsPerRow}
              onChange={(e) => setForm((f) => ({ ...f, seatsPerRow: e.target.value }))}
            />
          </div>
          <div className="flex items-center justify-between border border-border bg-bg p-3">
            <label htmlFor="sec-color" className="font-mono text-xs uppercase text-fg">
              Warna Aksen Denah
            </label>
            <input
              id="sec-color"
              type="color"
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              className="h-8 w-14 cursor-pointer bg-transparent"
            />
          </div>
          <Button type="submit" loading={creating} className="w-full">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Generate Section & Grid Kursi
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function AdminEventSectionsPage() {
  return (
    <AdminShell allowedRoles={[ROLES.ADMIN]}>
      <AdminSectionsContent />
    </AdminShell>
  );
}
