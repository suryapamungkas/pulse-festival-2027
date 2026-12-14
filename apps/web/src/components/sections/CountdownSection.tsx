"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { duration, ease } from "@/lib/motion-tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface CountdownSectionProps {
  targetIso: string;
  initialServerIso: string;
}

interface TimeParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

function computeParts(targetMs: number, nowServerMs: number): TimeParts {
  const diff = Math.max(0, Math.floor((targetMs - nowServerMs) / 1000));
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;
  return {
    days: String(days).padStart(3, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

function FlipDigit({ char, reduced }: { char: string; reduced: boolean }) {
  if (reduced) {
    return (
      <span className="inline-flex h-16 w-11 items-center justify-center border border-border bg-bg-elevated font-mono text-3xl font-bold text-fg sm:h-24 sm:w-16 sm:text-5xl">
        {char}
      </span>
    );
  }

  return (
    <span className="relative inline-flex h-16 w-11 items-center justify-center overflow-hidden border border-border bg-bg-elevated sm:h-24 sm:w-16">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-px bg-bg/80"
      />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={char}
          initial={{ y: "-65%", opacity: 0, rotateX: -75 }}
          animate={{ y: "0%", opacity: 1, rotateX: 0 }}
          exit={{ y: "65%", opacity: 0, rotateX: 75 }}
          transition={{ duration: duration.fast, ease: ease.outExpo }}
          className="font-mono text-3xl font-bold text-fg sm:text-5xl"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

// Drift-free server-synced countdown (A03, AGENTS.md 7.1 AC)
export function CountdownSection({ targetIso, initialServerIso }: CountdownSectionProps) {
  const reducedMotion = useReducedMotion();
  const targetMs = React.useMemo(() => Date.parse(targetIso), [targetIso]);
  const offsetRef = React.useRef<number>(Date.parse(initialServerIso) - Date.now());

  const [parts, setParts] = React.useState<TimeParts>(() =>
    computeParts(targetMs, Date.parse(initialServerIso)),
  );

  React.useEffect(() => {
    offsetRef.current = Date.parse(initialServerIso) - Date.now();

    const syncTick = () => {
      const serverNow = Date.now() + offsetRef.current;
      setParts(computeParts(targetMs, serverNow));
    };

    syncTick();
    const interval = setInterval(syncTick, 1000);

    // Recompute immediately when returning from a backgrounded tab to eliminate drift
    const onVisible = () => {
      if (!document.hidden) syncTick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [targetMs, initialServerIso]);

  const groups: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: "HARI", value: parts.days },
    { label: "JAM", value: parts.hours },
    { label: "MENIT", value: parts.minutes },
    { label: "DETIK", value: parts.seconds, accent: true },
  ];

  return (
    <section
      aria-labelledby="countdown-heading"
      className="border-b border-border bg-bg-elevated/60 px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
            HITUNG MUNDUR GERBANG BUKA
          </p>
          <h2
            id="countdown-heading"
            className="mt-2 font-display text-4xl uppercase tracking-wide text-fg sm:text-5xl"
          >
            MENUJU FREKUENSI PERTAMA
          </h2>
          <p className="mt-2 font-mono text-xs text-fg-muted">
            Tersinkronisasi langsung dengan jam server UTC → WIB (Asia/Jakarta).
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-3 sm:gap-5"
          aria-label={`Hitung mundur: ${parts.days} hari, ${parts.hours} jam, ${parts.minutes} menit, ${parts.seconds} detik`}
        >
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col items-center gap-2">
              <div
                className={`flex gap-1 ${group.accent ? "text-accent-lime [&_span]:text-accent-lime" : ""}`}
                aria-hidden="true"
              >
                {group.value.split("").map((digit, idx) => (
                  <FlipDigit key={idx} char={digit} reduced={reducedMotion} />
                ))}
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-fg-muted">
                {group.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
