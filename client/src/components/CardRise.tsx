import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { cardEntrance } from '../motionRules';

type Props = {
  /** The card's place on the page, 0 at the top. Read once, when first drawn. */
  index: number;
  /** Read once, when first drawn: true only when the results page opens. */
  play: boolean;
  children: ReactNode;
};

/**
 * One results card fading in and rising a little, a moment after the card above it. Only
 * opacity and position change, so the card is in place for scrolling and screen readers from
 * the start. Under Reduce Motion, or when the page is not opening, it is simply there.
 */
export default function CardRise({ index, play, children }: Props) {
  const reduced = useReducedMotion();
  const [from] = useState(() => cardEntrance(index, play, reduced));
  const [opacity] = useState(() => new Animated.Value(from.opacity));
  const [y] = useState(() => new Animated.Value(from.y));

  useLayoutEffect(() => {
    if (from.duration === 0) {
      return;
    }
    const settings = {
      duration: from.duration,
      delay: from.delay,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    };
    Animated.timing(opacity, { toValue: 1, ...settings }).start();
    Animated.timing(y, { toValue: 0, ...settings }).start();
  }, []);

  // Reduce Motion turned on halfway: everything where it ends, at once.
  useEffect(() => {
    if (reduced) {
      opacity.stopAnimation();
      y.stopAnimation();
      opacity.setValue(1);
      y.setValue(0);
    }
  }, [reduced]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY: y }] }}>{children}</Animated.View>
  );
}
