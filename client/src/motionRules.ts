/**
 * The numbers behind the app's motion and what Reduce Motion changes about them. Nothing from
 * React Native here, so the rules can be tested in Node (tests/motion.test.mjs).
 */
import type { StackChange } from './navigation';

/** In milliseconds. */
export const DURATION = {
  pressIn: 90,
  screen: 220,
  /** The plain fade that replaces movement under Reduce Motion. */
  reducedFade: 120,
} as const;

export const PRESS_SCALE = 0.97;

/** As far as the page's side padding, so a sliding screen never reaches past the window. */
export const SCREEN_SLIDE = 16;

export type Entrance = {
  /** Where the screen starts; it always ends at opacity 1 and x 0. */
  opacity: number;
  x: number;
  /** 0 when the screen is simply there. */
  duration: number;
};

/** How a screen comes in. Reduce Motion takes the slide away and shortens the fade. */
export function screenEntrance(change: StackChange, reduced: boolean): Entrance {
  if (change === 'none') {
    return { opacity: 1, x: 0, duration: 0 };
  }
  if (reduced || change === 'replace') {
    return { opacity: 0, x: 0, duration: reduced ? DURATION.reducedFade : DURATION.screen };
  }
  return {
    opacity: 0,
    x: change === 'forward' ? SCREEN_SLIDE : -SCREEN_SLIDE,
    duration: DURATION.screen,
  };
}
