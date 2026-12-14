"use client";

import * as React from "react";
import { MotionConfig } from "motion/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initSmoothScroll } from "@/lib/smooth-scroll";
import { useAuthStore } from "@/stores/auth-store";
import { ToastViewport } from "@/components/ui/ToastViewport";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const bootstrapAuth = useAuthStore((s) => s.bootstrap);

  React.useEffect(() => {
    void bootstrapAuth();
  }, [bootstrapAuth]);

  React.useEffect(() => {
    const cleanup = initSmoothScroll();
    return cleanup;
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        {children}
        <ToastViewport />
      </MotionConfig>
    </QueryClientProvider>
  );
}
