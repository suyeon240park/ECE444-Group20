import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { screenEntrance } from '../motionRules';
import { ViewportActive } from './InViewport';
import type { StackChange } from '../navigation';

type Props = {
  /** False while the screen stays mounted, hidden, under another one. */
  active: boolean;
  /** The change that put the screen on top; read only at that moment. */
  change: StackChange;
  children: ReactNode;
};

/**
 * Brings a screen in: a short slide and fade, or only a fade. The screen before it is gone at
 * once. The animated values last as long as the screen is mounted, so nothing in it is
 * remounted, and each time it is shown it ends fully visible and in place.
 */
export default function ScreenTransition({ active, change, children }: Props) {
  const reduced = useReducedMotion();
  // Already at the start of its entrance when first drawn, so it doesn't flash.
  const [first] = useState(() => screenEntrance(change, reduced));
  const [opacity] = useState(() => new Animated.Value(first.opacity));
  const [x] = useState(() => new Animated.Value(first.x));

  // Before the screen is drawn, for the same reason.
  useLayoutEffect(() => {
    // A hidden screen is only shown again by going back; it waits at the start of that.
    const from = screenEntrance(active ? change : 'back', reduced);
    opacity.setValue(from.opacity);
    x.setValue(from.x);
    if (!active || from.duration === 0) {
      return;
    }
    const settings = {
      duration: from.duration,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    };
    // Two animations, so stopping the slide below leaves the fade running.
    Animated.timing(opacity, { toValue: 1, ...settings }).start();
    Animated.timing(x, { toValue: 0, ...settings }).start();
  }, [active]);

  // Reduce Motion turned on halfway: stop moving.
  useEffect(() => {
    if (reduced) {
      x.setValue(0);
    }
  }, [reduced]);

  return (
    <Animated.View
      style={[styles.screen, !active && styles.hidden, { opacity, transform: [{ translateX: x }] }]}
    >
      {/* What is in a hidden screen never counts as scrolled into view. */}
      <ViewportActive active={active}>{children}</ViewportActive>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 20 },
  hidden: { display: 'none' },
});
