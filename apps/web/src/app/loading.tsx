export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Memuat halaman PULSE Festival 2027"
      className="mx-auto flex min-h-[70dvh] max-w-7xl flex-col items-center justify-center gap-4 px-4"
    >
      <div className="h-10 w-10 animate-spin border-2 border-border border-t-accent-lime" />
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-fg-muted">
        MENYINKRONKAN FREKUENSI...
      </p>
    </div>
  );
}
