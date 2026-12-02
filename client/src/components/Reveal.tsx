import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { revealDuration } from '../motionRules';

type Props = {
  open: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Content that fades in when opened and fades out before it goes when closed. Its height is
 * never animated, so nothing is clipped and no gap is left; the content below simply moves.
 * Instant under Reduce Motion.
 */
export default function Reveal({ open, style, children }: Props) {
  const reduced = useReducedMotion();
  // Still drawn while it fades out.
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) {
    setDrawn(true);
  }
  const [opacity] = useState(() => new Animated.Value(open ? 1 : 0));
  const first = useRef(true);

  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const duration = revealDuration(reduced);
    opacity.stopAnimation();
    if (duration === 0) {
      opacity.setValue(open ? 1 : 0);
      if (!open) {
        setDrawn(false);
      }
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: open ? 1 : 0,
      duration,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished && !open) {
        setDrawn(false);
      }
    });
    return () => animation.stop();
  }, [open]);

  // Reduce Motion turned on halfway: end where it was going.
  useEffect(() => {
    if (reduced) {
      opacity.stopAnimation();
      opacity.setValue(open ? 1 : 0);
      if (!open) {
        setDrawn(false);
      }
    }
  }, [reduced]);

  if (!open && !drawn) {
    return null;
  }
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}
