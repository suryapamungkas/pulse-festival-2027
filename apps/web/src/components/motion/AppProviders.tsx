"use client";

import * as React from "react";
import { LazyMotion, MotionConfig } from "motion/react";
import { useAuthStore } from "@/stores/auth-store";
import { ToastViewport } from "@/components/ui/ToastViewport";

// Load domMax animation/layout features asynchronously via dedicated split chunk
const loadMotionFeatures = () => import("./motion-features").then((mod) => mod.default);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const bootstrapAuth = useAuthStore((s) => s.bootstrap);

  React.useEffect(() => {
    void bootstrapAuth();
  }, [bootstrapAuth]);

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadMotionFeatures} strict>
        {children}
        <ToastViewport />
      </LazyMotion>
    </MotionConfig>
  );
}
