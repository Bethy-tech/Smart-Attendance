import type { Transition } from "motion/react";

/**
 * Standardized motion curves and durations.
 * Restrained, high-precision movement designed for clarity rather than spectacle.
 */
export const MOTION_EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const MOTION_DURATION = {
  instant: 0.12,
  fast: 0.18,
  base: 0.24,
  slow: 0.36,
} as const;

export const TRANSITION_FAST: Transition = {
  duration: MOTION_DURATION.fast,
  ease: MOTION_EASE_OUT_EXPO,
};

export const TRANSITION_BASE: Transition = {
  duration: MOTION_DURATION.base,
  ease: MOTION_EASE_OUT_EXPO,
};

export const SPRING_INDICATOR: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const SPRING_TACTILE: Transition = {
  type: "spring",
  stiffness: 500,
  damping: 32,
  mass: 0.6,
};
