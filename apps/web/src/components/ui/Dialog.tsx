"use client";

import * as React from "react";
import { X } from "lucide-react";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  fullscreen?: boolean;
  lightDismiss?: boolean;
  children: React.ReactNode;
}

// Native <dialog> modal adhering strictly to modern-web-guidance `dialog`:
// - Opens via showModal() (browser handles inert, focus trap, Esc, and focus restoration)
// - NO redundant role="dialog" or aria-modal
// - Resets dialog.returnValue = '' on close to prevent stale values
// - Uses closedby="any" + pointerdown/pointerup outside-rect fallback for browsers lacking closedby
export function useModalDialog(
  open: boolean,
  onClose: () => void,
  lightDismiss = true,
): {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  dialogProps: Record<string, unknown>;
} {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = React.useRef(false);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const dialogProps: Record<string, unknown> = {
    onPointerDown: (e: React.PointerEvent<HTMLDialogElement>) => {
      if (!lightDismiss || typeof window === "undefined") return;
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        pressedOutsideRef.current = isPointerOutside(e);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLDialogElement>) => {
      if (!lightDismiss || typeof window === "undefined") return;
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        if (pressedOutsideRef.current && isPointerOutside(e)) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }
    },
  };

  if (lightDismiss) {
    dialogProps.closedby = "any";
  }

  return { dialogRef, dialogProps };
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  fullscreen = false,
  lightDismiss = true,
  children,
}: DialogProps) {
  const titleId = React.useId();
  const descId = React.useId();
  const { dialogRef, dialogProps } = useModalDialog(open, onClose, lightDismiss);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className={fullscreen ? "pulse-dialog-fullscreen" : "pulse-dialog"}
      {...dialogProps}
    >
      {fullscreen ? (
        <div className="relative flex h-full w-full flex-col items-center justify-center p-6">
          <div className="absolute right-4 top-4 flex items-center gap-3">
            <h1 id={titleId} className="visually-hidden">
              {title}
            </h1>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup mode layar penuh"
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-2 border-fg-on-accent bg-fg-on-accent px-4 font-mono text-xs uppercase tracking-widest text-fg transition-transform active:scale-95"
            >
              <X className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Tutup
            </button>
          </div>
          {children}
        </div>
      ) : (
        <div className="flex max-h-[88dvh] w-full flex-col border border-border bg-bg-elevated shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div>
              <h1 id={titleId} className="font-display text-2xl uppercase tracking-wide text-fg">
                {title}
              </h1>
              {description ? (
                <p id={descId} className="mt-1 text-sm text-fg-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup dialog"
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-border text-fg-muted transition-colors hover:border-accent-lime hover:text-accent-lime"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
