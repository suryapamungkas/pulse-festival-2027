import Link from "next/link";

export function FooterSection() {
  return (
    <footer className="bg-bg-elevated px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-10 border-b border-border pb-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-4xl uppercase tracking-wider text-fg">
              PULSE <span className="text-accent-lime">FESTIVAL 2027</span>
            </p>
            <p className="mt-3 max-w-sm text-sm text-fg-muted">
              Pengalaman festival musik elektronik malam hari di JIExpo Kemayoran, Jakarta. Didukung
              sistem booking real-time bebas double-booking dan verifikasi QR kriptografi.
            </p>
          </div>

          <nav
            aria-label="Footer Navigasi"
            className="grid grid-cols-2 gap-8 md:col-span-7 sm:grid-cols-3"
          >
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-accent-lime">
                Eksplorasi
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-fg-muted">
                <li>
                  <Link href="/#lineup" className="hover:text-fg">
                    Lineup Artis
                  </Link>
                </li>
                <li>
                  <Link href="/#jadwal" className="hover:text-fg">
                    Jadwal 3 Hari
                  </Link>
                </li>
                <li>
                  <Link href="/events/pulse-festival-2027" className="hover:text-fg">
                    Detail Event
                  </Link>
                </li>
                <li>
                  <Link href="/events/pulse-festival-2027/seats" className="hover:text-fg">
                    Denah Kursi Live
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-accent-lime">
                Akun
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
                    Tiket Saya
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
            © 2026–2027 PULSE Festival 2027 · Dibangun oleh{" "}
            <strong className="text-fg">Nur Hidayat Surya Pamungkas</strong>. Pembayaran diproses
            dalam mode Midtrans Sandbox.
          </p>
          <p className="text-accent-lime">TIMEZONE: ASIA/JAKARTA (WIB)</p>
        </div>
      </div>
    </footer>
  );
}
