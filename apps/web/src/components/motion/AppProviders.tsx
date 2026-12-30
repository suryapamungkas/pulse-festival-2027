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

  return (
    <MotionConfig reducedMotion="user">
      {children}
      <ToastViewport />
    </MotionConfig>
  );
}
