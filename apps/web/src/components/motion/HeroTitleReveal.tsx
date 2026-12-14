"use client";

import { motion } from "motion/react";
import { duration, ease } from "@/lib/motion-tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface HeroTitleRevealProps {
  lines: string[];
  className?: string;
}

// Letter-by-letter stagger reveal using ONLY transform & opacity (A02)
export function HeroTitleReveal({ lines, className = "" }: HeroTitleRevealProps) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return (
      <h1 className={className}>
        {lines.map((line, i) => (
          <span key={i} className="block">
            {line}
          </span>
        ))}
      </h1>
    );
  }

  let charIndex = 0;

  return (
    <h1 className={className} aria-label={lines.join(" ")}>
      {lines.map((line, lineIdx) => (
        <span key={lineIdx} className="block overflow-hidden" aria-hidden="true">
          {line.split("").map((char, idx) => {
            const delay = 0.05 + charIndex * 0.025;
            charIndex += 1;
            return (
              <motion.span
                key={`${lineIdx}-${idx}`}
                initial={{ y: "105%", opacity: 0 }}
                animate={{ y: "0%", opacity: 1 }}
                transition={{
                  duration: duration.slow,
                  ease: ease.outExpo,
                  delay,
                }}
                className="inline-block"
              >
                {char === " " ? "\u00A0" : char}
              </motion.span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}
