"use client";

import * as React from "react";
import { motion } from "motion/react";
import { duration, ease } from "@/lib/motion-tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";

// Native Next.js App Router template remounts cleanly per navigation without React hydration conflicts (A09)
export default function Template({ children }: { children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reducedMotion ? duration.instant : duration.base,
        ease: ease.outExpo,
      }}
    >
      {children}
    </motion.div>
  );
}
