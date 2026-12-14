"use client";

import * as React from "react";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-danger">GANGGUAN SISTEM</p>
      <h1 className="mt-3 font-display text-5xl uppercase tracking-wide text-fg">
        TERJADI KESALAHAN
      </h1>
      <p className="mt-3 text-sm text-fg-muted">
        {error.message || "Halaman gagal dimuat sementara. Silakan muat ulang."}
      </p>
      <div className="mt-7">
        <Button type="button" onClick={reset}>
          Muat Ulang Halaman
        </Button>
      </div>
    </div>
  );
}
