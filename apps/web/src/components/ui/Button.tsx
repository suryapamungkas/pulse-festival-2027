"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { spring } from "@/lib/motion-tokens";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent-lime text-fg-on-accent font-bold border border-accent-lime hover:brightness-110 shadow-[0_0_24px_var(--glow-lime)]",
  secondary:
    "bg-accent-violet text-fg font-semibold border border-accent-violet hover:brightness-110 shadow-[0_0_20px_var(--glow-violet)]",
  outline:
    "bg-transparent text-fg border border-border hover:border-accent-lime hover:text-accent-lime",
  ghost: "bg-transparent text-fg-muted hover:text-fg hover:bg-surface/60 border border-transparent",
  danger:
    "bg-danger/15 text-danger border border-danger/50 hover:bg-danger hover:text-fg-on-accent font-semibold",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3.5 text-xs tracking-wider uppercase",
  md: "min-h-11 px-5 text-sm tracking-wide uppercase",
  lg: "min-h-13 px-7 text-base tracking-wider uppercase",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      className = "",
      type = "button",
      children,
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        whileHover={isDisabled ? undefined : { scale: 1.02 }}
        whileTap={isDisabled ? undefined : { scale: 0.97 }}
        transition={spring.snappy}
        className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-none font-mono transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {loading ? (
          <>
            <span
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
              aria-hidden="true"
            />
            <span>Memproses...</span>
          </>
        ) : (
          children
        )}
      </motion.button>
    );
  },
);
Button.displayName = "Button";
