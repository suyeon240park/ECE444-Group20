/** Shared motion settings. The numbers and the Reduce Motion rules are in motionRules.ts. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

import { DURATION, PULSE_LOW } from './motionRules';

/** The web has no native driver, and asking for it there logs a warning. */
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export const EASING = {
  /** For things coming in: quick at first, then settling. */
  enter: Easing.out(Easing.cubic),
  /** For things going to and fro: soft at both ends. */
  swing: Easing.inOut(Easing.sin),
};

/** The release of a press: quick, with a barely visible overshoot. */
export const PRESS_SPRING = { stiffness: 400, damping: 26, mass: 1 };

/** A check popping in: quick, with a small overshoot. */
export const CHECK_SPRING = { stiffness: 320, damping: 18, mass: 1 };

// One copy for the whole app, asked for at start-up, so it is known before anything moves.
// On the web it is read from matchMedia: react-native-web mixes up AccessibilityInfo listeners
// that share the same source text.
let reduced = false;
const listeners = new Set<() => void>();

function setReduced(value: boolean) {
  if (value !== reduced) {
    reduced = value;
    listeners.forEach((listener) => listener());
  }
}

function watchReducedMotion() {
  if (Platform.OS === 'web') {
    const query =
      typeof window === 'undefined'
        ? undefined
        : window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (query) {
      setReduced(query.matches);
      // Older Safari has no addEventListener here; it keeps the value from start-up.
      query.addEventListener?.('change', (event) => setReduced(event.matches));
    }
    return;
  }
  let changed = false;
  AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
    changed = true;
    setReduced(value);
  });
  AccessibilityInfo.isReduceMotionEnabled().then(
    // A change that came in while asking is newer than the answer.
    (value) => {
      if (!changed) {
        setReduced(value);
      }
    },
    () => undefined,
  );
}

watchReducedMotion();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => reduced;

/** Whether the person asked their device for less motion. Follows the setting live. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * An opacity that breathes between 1 and PULSE_LOW while mounted, for "still working". Under
 * Reduce Motion it stays at 1. The loop ends when the component that uses it goes away.
 */
export function usePulse(): Animated.Value {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    const settings = {
      duration: DURATION.pulse,
      easing: EASING.swing,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    };
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: PULSE_LOW, ...settings }),
        Animated.timing(value, { toValue: 1, ...settings }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, value]);
  return value;
}
