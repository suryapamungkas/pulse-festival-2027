"use client";

import { Clock } from "lucide-react";

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        callbacks: {
          onSuccess?: () => void;
          onPending?: () => void;
          onError?: () => void;
          onClose?: () => void;
        },
      ) => void;
    };
  }
}

export function loadMidtransSnapScript(): Promise<void> {
  if (typeof window === "undefined" || window.snap) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById("midtrans-snap-js");
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.id = "midtrans-snap-js";
    script.src = "https://app.sandbox.midtrans.com/snap/snap.js";
    script.setAttribute(
      "data-client-key",
      process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? "SB-Mid-client-xxxx",
    );
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Gagal memuat Midtrans Snap."));
    document.body.appendChild(script);
  });
}

// Animated SVG stroke-dashoffset hold countdown ring synced strictly to server expiresAt (A10)
export function HoldTimerRing({
  remainingSeconds,
  totalSeconds,
}: {
  remainingSeconds: number;
  totalSeconds: number;
}) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, remainingSeconds / Math.max(1, totalSeconds)));
  const dashOffset = circumference * (1 - progress);
  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const secs = String(remainingSeconds % 60).padStart(2, "0");
  const urgent = remainingSeconds <= 90;

  return (
    <div className="flex items-center gap-4 border border-border bg-bg p-4">
      <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 76 76" aria-hidden="true">
          <circle cx="38" cy="38" r={radius} fill="none" stroke="var(--border)" strokeWidth="5" />
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke={urgent ? "var(--danger)" : "var(--accent-lime)"}
            strokeWidth="5"
            strokeLinecap="square"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.9s linear" }}
          />
        </svg>
        <span
          className={`absolute font-mono text-sm font-bold ${
            urgent ? "text-danger" : "text-accent-lime"
          }`}
        >
          {mins}:{secs}
        </span>
      </div>

      <div>
        <p className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-fg-muted">
          <Clock className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
          SISA WAKTU HOLD KURSI
        </p>
        <p className="mt-1 text-sm text-fg">
          {urgent
            ? "Segera selesaikan pembayaran sebelum kursi otomatis dilepas!"
            : "Kursi terkunci eksklusif untuk Anda selama timer berjalan."}
        </p>
      </div>
    </div>
  );
}
