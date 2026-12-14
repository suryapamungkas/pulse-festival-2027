"use client";

import * as React from "react";
import Link from "next/link";
import { Layers, Plus, Trash2 } from "lucide-react";
import { formatWibDateTime, ROLES } from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { useToastStore } from "@/stores/toast-store";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";

interface AdminEventItem {
  id: string;
  slug: string;
  title: string;
  venue: string;
  startAt: string;
  endAt: string;
  description: string;
  published: boolean;
  bookingsCount: number;
  sections: Array<{ id: string; name: string; totalSeats: number }>;
}

function AdminEventsContent() {
  const pushToast = useToastStore((s) => s.push);
  const [events, setEvents] = React.useState<AdminEventItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [form, setForm] = React.useState({
    slug: "",
    title: "",
    venue: "",
    startAt: "2027-09-10T10:00",
    endAt: "2027-09-10T16:00",
    description: "",
    published: true,
  });

  const loadEvents = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<AdminEventItem[]>("/admin/events");
      setEvents(data);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/admin/events", {
        method: "POST",
        body: {
          slug: form.slug.trim().toLowerCase(),
          title: form.title.trim(),
          venue: form.venue.trim(),
          startAt: new Date(form.startAt).toISOString(),
          endAt: new Date(form.endAt).toISOString(),
          description: form.description.trim(),
          published: form.published,
        },
      });
      setCreateOpen(false);
      setForm({
        slug: "",
        title: "",
        venue: "",
        startAt: "2027-09-10T10:00",
        endAt: "2027-09-10T16:00",
        description: "",
        published: true,
      });
      pushToast({ variant: "success", title: "Event berhasil dibuat" });
      await loadEvents();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal membuat event",
        description: err instanceof Error ? err.message : "Periksa kembali input Anda.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (ev: AdminEventItem) => {
    try {
      await apiFetch(`/admin/events/${ev.id}`, {
        method: "PATCH",
        body: { published: !ev.published },
      });
      pushToast({
        variant: "success",
        title: ev.published ? "Event diubah ke Draft" : "Event dipublikasikan",
      });
      await loadEvents();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal memperbarui status",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    }
  };

  const handleDelete = async (ev: AdminEventItem) => {
    try {
      await apiFetch(`/admin/events/${ev.id}`, { method: "DELETE" });
      pushToast({ variant: "info", title: `Event ${ev.title} dihapus` });
      await loadEvents();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Tidak dapat menghapus event",
        description: err instanceof Error ? err.message : "Event mungkin sudah memiliki transaksi.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            MANAJEMEN KATALOG
          </p>
          <h1 className="mt-1 font-display text-5xl uppercase tracking-wide text-fg">
            KELOLA EVENT
          </h1>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Event
        </Button>
      </div>

      {loading ? (
        <p className="py-12 font-mono text-xs text-fg-muted">Memuat daftar event...</p>
      ) : (
        <div className="grid gap-4">
          {events.map((ev) => (
            <article
              key={ev.id}
              className="flex flex-col justify-between gap-4 border border-border bg-bg-elevated p-5 md:flex-row md:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest ${
                      ev.published
                        ? "border-success/50 bg-success/10 text-success"
                        : "border-border bg-surface text-fg-muted"
                    }`}
                  >
                    {ev.published ? "TERPUBLIKASI" : "DRAFT"}
                  </span>
                  <span className="font-mono text-xs text-fg-muted">/{ev.slug}</span>
                </div>
                <h2 className="mt-2 font-display text-3xl uppercase tracking-wide text-fg">
                  {ev.title}
                </h2>
                <p className="mt-1 font-mono text-xs text-fg-muted">
                  {ev.venue} · {formatWibDateTime(ev.startAt)} · {ev.sections.length} section ·{" "}
                  {ev.bookingsCount} booking
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/admin/events/${ev.id}/sections`}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-accent-lime bg-accent-lime/10 px-4 font-mono text-xs font-bold uppercase tracking-wider text-accent-lime hover:bg-accent-lime hover:text-fg-on-accent"
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  Section & Kursi
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTogglePublish(ev)}
                >
                  {ev.published ? "Set Draft" : "Publikasikan"}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => handleDelete(ev)}
                  aria-label={`Hapus event ${ev.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Event Baru"
        description="Event baru dapat langsung dikonfigurasi section dan harga kursinya."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Judul Event"
            required
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          />
          <Input
            label="Slug URL"
            hint="Hanya huruf kecil, angka, dan tanda hubung (mis: pulse-bali-2027)"
            required
            value={form.slug}
            onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
          />
          <Input
            label="Venue"
            required
            value={form.venue}
            onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Waktu Mulai"
              type="datetime-local"
              required
              value={form.startAt}
              onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
            />
            <Input
              label="Waktu Selesai"
              type="datetime-local"
              required
              value={form.endAt}
              onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="event-desc"
              className="font-mono text-xs uppercase tracking-widest text-fg"
            >
              Deskripsi *
            </label>
            <textarea
              id="event-desc"
              rows={3}
              required
              minLength={10}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="border border-border bg-bg p-3 text-sm text-fg focus:border-accent-lime focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              Simpan Event
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function AdminEventsPage() {
  return (
    <AdminShell allowedRoles={[ROLES.ADMIN]}>
      <AdminEventsContent />
    </AdminShell>
  );
}
