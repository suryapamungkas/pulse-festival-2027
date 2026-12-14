"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

// Follows modern-web-guidance validate-input-after-interaction & accessibility:
// - Format hints placed ABOVE the input so autofill/mobile keyboards never cover them
// - aria-invalid defaults to "false" and switches to "true" only when invalid
// - aria-describedby links error ID only while error is displayed
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, id, className = "", onBlur, onChange, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const [touched, setTouched] = React.useState(false);

    const hasError = Boolean(error);
    const describedBy = [hint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(" ");

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="font-mono text-xs uppercase tracking-widest text-fg">
          {label}
          {props.required ? (
            <span className="ml-1 text-accent-lime" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>

        {hint ? (
          <p id={hintId} className="text-xs text-fg-muted">
            {hint}
          </p>
        ) : null}

        <input
          ref={ref}
          id={inputId}
          aria-invalid={hasError ? "true" : "false"}
          aria-describedby={describedBy || undefined}
          onBlur={(e) => {
            setTouched(true);
            onBlur?.(e);
          }}
          onChange={onChange}
          className={`pulse-input min-h-11 w-full rounded-none border bg-bg-elevated px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-muted/50 transition-colors focus:border-accent-lime focus:outline-none ${
            hasError
              ? "border-danger user-invalid-fallback"
              : touched
                ? "border-border"
                : "border-border"
          } ${className}`}
          {...props}
        />

        {hasError ? (
          <p id={errorId} className="flex items-center gap-1.5 text-xs text-danger">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Error: {error}</span>
          </p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = "Input";
