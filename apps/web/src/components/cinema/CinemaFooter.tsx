import Link from "next/link";

export function CinemaFooter() {
  return (
    <footer className="border-t border-border bg-bg-elevated px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-10 border-b border-border pb-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-4xl uppercase tracking-wider text-fg">
              PULSE <span className="text-accent-lime">CINEMA</span>
            </p>
            <p className="mt-3 max-w-sm text-sm text-fg-muted">
              Platform pemesanan tiket bioskop Studio 3D interaktif di Surabaya dan Jakarta. Cek
              pandangan kursi langsung ke layar 2,39:1, kunci kursi real-time bebas double-booking,
              dan tiket QR bertanda tangan kriptografi.
            </p>
          </div>

          <nav
            aria-label="Footer Navigasi"
            className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7"
          >
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-accent-lime">
                Bioskop & Jadwal
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-fg-muted">
                <li>
                  <Link href="/" className="hover:text-fg">
                    Sedang Tayang
                  </Link>
                </li>
                <li>
                  <Link href="/?city=surabaya" className="hover:text-fg">
                    PULSE Cinema Surabaya
                  </Link>
                </li>
                <li>
                  <Link href="/?city=jakarta" className="hover:text-fg">
                    PULSE Cinema Jakarta
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-accent-lime">
                Akun Penonton
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-fg-muted">
                <li>
                  <Link href="/login" className="hover:text-fg">
                    Masuk
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-fg">
                    Daftar Akun
                  </Link>
                </li>
                <li>
                  <Link href="/account/tickets" className="hover:text-fg">
                    Tiket Saya (QR)
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-accent-pink">
                Operasional
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-fg-muted">
                <li>
                  <Link href="/admin" className="hover:text-fg">
                    Dashboard Admin
                  </Link>
                </li>
                <li>
                  <Link href="/admin/scanner" className="hover:text-fg">
                    Scanner Gerbang QR
                  </Link>
                </li>
                <li>
                  <Link href="/admin/orders" className="hover:text-fg">
                    Daftar Pesanan
                  </Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-fg-muted">
          <p>
            © 2026–2027 PULSE Cinema · Dibangun oleh{" "}
            <strong className="text-fg">Nur Hidayat Surya Pamungkas</strong>. Pembayaran diproses
            dalam mode Midtrans Sandbox.
          </p>
          <p className="text-accent-lime">TIMEZONE: ASIA/JAKARTA (WIB)</p>
        </div>
      </div>
    </footer>
  );
}
