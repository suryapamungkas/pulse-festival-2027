"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { spring } from "@/lib/motion-tokens";
import { useToastStore, type ToastVariant } from "@/stores/toast-store";

const variantStyles: Record<ToastVariant, string> = {
  info: "border-accent-violet bg-bg-elevated text-fg",
  success: "border-success bg-bg-elevated text-fg",
  warning: "border-warning bg-bg-elevated text-fg",
  error: "border-danger bg-bg-elevated text-fg",
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === "success") {
    return <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />;
  }
  if (variant === "warning") {
    return <AlertTriangle className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />;
  }
  if (variant === "error") {
    return <XCircle className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />;
  }
  return <Info className="h-5 w-5 shrink-0 text-accent-lime" aria-hidden="true" />;
}

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-[min(92vw,24rem)] flex-col gap-2.5 lg:bottom-4"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.92 }}
            transition={spring.snappy}
            role={toast.variant === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-3 border-l-4 border border-border px-4 py-3.5 shadow-2xl ${variantStyles[toast.variant]}`}
          >
            <ToastIcon variant={toast.variant} />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs font-bold uppercase tracking-wider">{toast.title}</p>
              {toast.description ? (
                <p className="mt-1 text-xs text-fg-muted">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Tutup notifikasi"
              className="inline-flex min-h-7 min-w-7 cursor-pointer items-center justify-center text-fg-muted hover:text-fg"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
