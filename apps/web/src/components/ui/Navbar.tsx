"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { LogOut, Menu, QrCode, Shield, Ticket, User, X } from "lucide-react";
import { ROLES } from "@pulse/shared";
import { duration, ease, spring } from "@/lib/motion-tokens";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

const NAV_LINKS = [
  { href: "/", label: "Beranda" },
  { href: "/events/pulse-festival-2027", label: "Event & Tiket" },
  { href: "/events/pulse-festival-2027/seats", label: "Denah Kursi" },
  { href: "/cinema", label: "Bioskop" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const pushToast = useToastStore((s) => s.push);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    pushToast({
      variant: "info",
      title: "Berhasil keluar",
      description: "Sesi akun Anda telah ditutup dengan aman.",
    });
    router.push("/");
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 border-b transition-colors duration-300 ${
        scrolled
          ? "border-border bg-bg/90 backdrop-blur-md"
          : "border-transparent bg-bg/40 backdrop-blur-sm"
      }`}
    >
      <a
        href="#main-content"
        className="visually-hidden fixed left-4 top-4 z-50 border-2 border-accent-lime bg-bg px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent-lime"
      >
        Lewati ke konten utama
      </a>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group inline-flex min-h-10 shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-accent-lime"
        >
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center bg-accent-lime font-display text-lg leading-none text-fg-on-accent transition-transform group-hover:rotate-6">
            P
          </span>
          <span className="font-display text-2xl uppercase tracking-wider text-fg">
            PULSE <span className="text-accent-lime">2027</span>
          </span>
        </Link>

        <nav aria-label="Utama" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative shrink-0 whitespace-nowrap px-3 py-2 font-mono text-xs uppercase tracking-widest transition-colors ${
                  active ? "text-accent-lime" : "text-fg-muted hover:text-fg"
                }`}
              >
                {item.label}
                {active ? (
                  <motion.span
                    layoutId="nav-active-bar"
                    transition={spring.snappy}
                    className="absolute inset-x-3 -bottom-px h-0.5 bg-accent-lime"
                  />
                ) : null}
              </Link>
            );
          })}

          {user ? (
            <Link
              href="/account/tickets"
              className={`relative shrink-0 whitespace-nowrap px-3 py-2 font-mono text-xs uppercase tracking-widest transition-colors ${
                pathname.startsWith("/account") ? "text-accent-lime" : "text-fg-muted hover:text-fg"
              }`}
            >
              Tiket Saya
              {pathname.startsWith("/account") ? (
                <motion.span
                  layoutId="nav-active-bar"
                  transition={spring.snappy}
                  className="absolute inset-x-3 -bottom-px h-0.5 bg-accent-lime"
                />
              ) : null}
            </Link>
          ) : null}

          {user && (user.role === ROLES.ADMIN || user.role === ROLES.STAFF) ? (
            <Link
              href={user.role === ROLES.ADMIN ? "/admin" : "/admin/scanner"}
              className={`relative shrink-0 whitespace-nowrap px-3 py-2 font-mono text-xs uppercase tracking-widest transition-colors ${
                pathname.startsWith("/admin") ? "text-accent-pink" : "text-fg-muted hover:text-fg"
              }`}
            >
              {user.role === ROLES.ADMIN ? "Admin" : "Scanner"}
            </Link>
          ) : null}
        </nav>

        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          {user ? (
            <>
              <div className="flex items-center gap-2 border border-border bg-bg-elevated px-3 py-1.5 font-mono text-xs">
                <User className="h-3.5 w-3.5 shrink-0 text-accent-lime" aria-hidden="true" />
                <span className="max-w-28 truncate text-fg">{user.name}</span>
                <span className="shrink-0 border border-border bg-surface px-1.5 py-0.5 text-[10px] uppercase text-accent-lime">
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Keluar dari akun"
                className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border border-border px-3 font-mono text-xs uppercase tracking-wider text-fg-muted transition-colors hover:border-danger hover:text-danger"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:text-fg"
              >
                Masuk
              </Link>
              <Link
                href="/events/pulse-festival-2027/seats"
                className="inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap border border-accent-lime bg-accent-lime px-4 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                Beli Tiket
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center border border-border text-fg lg:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.nav
            aria-label="Navigasi seluler"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: duration.fast, ease: ease.outExpo }}
            className="border-t border-border bg-bg-elevated px-4 py-4 lg:hidden"
          >
            <ul className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="flex min-h-11 items-center px-3 font-mono text-sm uppercase tracking-widest text-fg hover:bg-surface hover:text-accent-lime"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
              {user ? (
                <>
                  <li>
                    <Link
                      href="/account/tickets"
                      className="flex min-h-11 items-center gap-2 px-3 font-mono text-sm uppercase tracking-widest text-fg hover:bg-surface hover:text-accent-lime"
                    >
                      <Ticket className="h-4 w-4" aria-hidden="true" />
                      Tiket Saya
                    </Link>
                  </li>
                  {user.role === ROLES.ADMIN ? (
                    <li>
                      <Link
                        href="/admin"
                        className="flex min-h-11 items-center gap-2 px-3 font-mono text-sm uppercase tracking-widest text-accent-pink hover:bg-surface"
                      >
                        <Shield className="h-4 w-4" aria-hidden="true" />
                        Dashboard Admin
                      </Link>
                    </li>
                  ) : null}
                  {user.role === ROLES.ADMIN || user.role === ROLES.STAFF ? (
                    <li>
                      <Link
                        href="/admin/scanner"
                        className="flex min-h-11 items-center gap-2 px-3 font-mono text-sm uppercase tracking-widest text-accent-lime hover:bg-surface"
                      >
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        Scanner QR
                      </Link>
                    </li>
                  ) : null}
                  <li className="mt-2 border-t border-border pt-2">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 font-mono text-sm uppercase tracking-widest text-danger"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Keluar ({user.name})
                    </button>
                  </li>
                </>
              ) : (
                <li className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-3">
                  <Link
                    href="/login"
                    className="flex min-h-11 items-center justify-center border border-border font-mono text-xs uppercase tracking-widest text-fg"
                  >
                    Masuk
                  </Link>
                  <Link
                    href="/register"
                    className="flex min-h-11 items-center justify-center bg-accent-lime font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
                  >
                    Daftar
                  </Link>
                </li>
              )}
            </ul>
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
