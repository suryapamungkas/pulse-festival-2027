"use client";

import * as React from "react";
import { MotionConfig } from "motion/react";
import { useAuthStore } from "@/stores/auth-store";
import { ToastViewport } from "@/components/ui/ToastViewport";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const bootstrapAuth = useAuthStore((s) => s.bootstrap);

  React.useEffect(() => {
    void bootstrapAuth();
  }, [bootstrapAuth]);

  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import("@/lib/smooth-scroll").then(({ initSmoothScroll }) => {
      if (cancelled) return;
      cleanup = initSmoothScroll();
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {children}
      <ToastViewport />
    </MotionConfig>
  );
}
