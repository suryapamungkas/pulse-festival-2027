// Centralized motion tokens mandated by AGENTS.md 5.5
export const duration = {
  instant: 0.12,
  fast: 0.2,
  base: 0.35,
  slow: 0.6,
  cinematic: 0.9,
} as const;

export const ease = {
  outExpo: [0.16, 1, 0.3, 1] as const,
  outQuint: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const spring = {
  snappy: { type: "spring" as const, stiffness: 500, damping: 32 },
  soft: { type: "spring" as const, stiffness: 180, damping: 22 },
};
