import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent-pink">ERROR 404</p>
      <h1 className="mt-3 font-display text-6xl uppercase tracking-wide text-fg sm:text-7xl">
        HALAMAN TIDAK DITEMUKAN
      </h1>
      <p className="mt-3 text-sm text-fg-muted">
        Tautan yang Anda buka mungkin sudah berpindah atau jadwal tayang tidak tersedia.
      </p>
      <Link
        href="/"
        className="mt-7 inline-flex min-h-12 items-center border border-accent-lime bg-accent-lime px-7 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
      >
        Lihat Jadwal PULSE Cinema
      </Link>
    </div>
  );
}
