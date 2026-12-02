import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { homeEntrance } from '../motionRules';

type Props = {
  /** Read once, when first drawn: true only for the first home screen after launch. */
  firstLaunch: boolean;
  children: ReactNode;
};

/** Fades its content in and lifts it a little, once. A plain short fade under Reduce Motion. */
export default function RiseIn({ firstLaunch, children }: Props) {
  const reduced = useReducedMotion();
  const [from] = useState(() => homeEntrance(firstLaunch, reduced));
  const [opacity] = useState(() => new Animated.Value(from.opacity));
  const [y] = useState(() => new Animated.Value(from.y));

  useLayoutEffect(() => {
    if (from.duration === 0) {
      return;
    }
    const settings = {
      duration: from.duration,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    };
    Animated.timing(opacity, { toValue: 1, ...settings }).start();
    Animated.timing(y, { toValue: 0, ...settings }).start();
  }, []);

  // Reduce Motion turned on halfway: stop moving.
  useEffect(() => {
    if (reduced) {
      y.setValue(0);
    }
  }, [reduced]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY: y }] }}>
      {children}
    </Animated.View>
  );
}
