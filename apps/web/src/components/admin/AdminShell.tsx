"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, CalendarRange, ClipboardList, QrCode, ShieldAlert } from "lucide-react";
import { ROLES, type AdminShowtimeItem, type Role } from "@pulse/shared";

export function formatAdminShowtimeLabel(st: AdminShowtimeItem): string {
  return `${st.movieTitle} (${st.ageRating}) · ${st.cinemaName} · ${st.studioName} · ${st.dateWib} ${st.timeWib}`;
}
import { useAuthStore } from "@/stores/auth-store";

interface AdminShellProps {
  allowedRoles: Role[];
  children: React.ReactNode;
}

const ADMIN_NAV = [
  { href: "/admin", label: "Ringkasan", icon: BarChart3, roles: [ROLES.ADMIN] as Role[] },
  {
    href: "/admin/showtimes",
    label: "Jadwal Studio",
    icon: CalendarRange,
    roles: [ROLES.ADMIN] as Role[],
  },
  {
    href: "/admin/orders",
    label: "Daftar Order",
    icon: ClipboardList,
    roles: [ROLES.ADMIN] as Role[],
  },
  {
    href: "/admin/scanner",
    label: "Scanner QR",
    icon: QrCode,
    roles: [ROLES.STAFF, ROLES.ADMIN] as Role[],
  },
];

export function AdminShell({ allowedRoles, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  React.useEffect(() => {
    if (initialized && !user) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [initialized, user, pathname, router]);

  if (!initialized || !user) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center font-mono text-xs uppercase tracking-widest text-fg-muted">
        Memverifikasi otorisasi server...
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <ShieldAlert className="mx-auto h-12 w-12 text-danger" aria-hidden="true" />
        <h1 className="mt-4 font-display text-4xl uppercase text-fg">AKSES DITOLAK (403)</h1>
        <p className="mt-2 text-sm text-fg-muted">
          Halaman ini hanya tersedia untuk peran {allowedRoles.join(" / ")}. Semua endpoint juga
          dilindungi guard peran di server.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center border border-accent-lime bg-accent-lime px-6 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
        >
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <nav aria-label="Navigasi Admin" className="flex flex-wrap gap-2">
          {ADMIN_NAV.filter((item) => item.roles.includes(user.role)).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-10 items-center gap-2 border px-4 font-mono text-xs uppercase tracking-widest transition-colors ${
                  active
                    ? "border-accent-lime bg-accent-lime font-bold text-fg-on-accent"
                    : "border-border bg-bg-elevated text-fg-muted hover:border-fg/50 hover:text-fg"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <span className="border border-border bg-bg-elevated px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-accent-pink">
          PERAN: {user.role}
        </span>
      </div>

      {children}
    </div>
  );
}
