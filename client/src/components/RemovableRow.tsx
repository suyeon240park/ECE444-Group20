import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';

import { EASING, useReducedMotion } from '../motion';
import { rowRemoval } from '../motionRules';

type Props = {
  /** True once the row is being removed. False again brings it back, e.g. when removal failed. */
  leaving: boolean;
  /** Called when the row has gone from view; the list then drops it. */
  onGone: () => void;
  /** The space between rows in the list, closed together with the row's own height. */
  gap: number;
  /** An opacity shared by every row, for fading the whole list out at once. */
  listOpacity?: Animated.Value;
  children: ReactNode;
};

/**
 * A list row that fades and slides a little when removed, then closes its space so the rows
 * below move up. The height changes, so this runs on the JavaScript side, not the native
 * driver; it lasts about 250 ms. Under Reduce Motion the row simply disappears.
 */
export default function RemovableRow({ leaving, onGone, gap, listOpacity, children }: Props) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const [x] = useState(() => new Animated.Value(0));
  const [height] = useState(() => new Animated.Value(0));
  const [margin] = useState(() => new Animated.Value(0));
  // The height is fixed only while the row closes or opens again; otherwise it follows content.
  const [fixed, setFixed] = useState(false);
  const measured = useRef(0);
  const first = useRef(true);
  const shown = useMemo(
    () => (listOpacity ? Animated.multiply(opacity, listOpacity) : opacity),
    [listOpacity, opacity],
  );
  const gone = useRef(onGone);
  gone.current = onGone;

  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timing = rowRemoval(reduced);
    const settings = { easing: EASING.enter, useNativeDriver: false, isInteraction: false };
    if (leaving) {
      if (timing.fade === 0) {
        gone.current();
        return;
      }
      height.setValue(measured.current);
      margin.setValue(0);
      setFixed(true);
      const animation = Animated.sequence([
        Animated.parallel([
          Animated.timing(opacity, { toValue: 0, duration: timing.fade, ...settings }),
          Animated.timing(x, { toValue: -timing.slide, duration: timing.fade, ...settings }),
        ]),
        Animated.parallel([
          Animated.timing(height, { toValue: 0, duration: timing.collapse, ...settings }),
          // A negative margin as large as the gap, so no empty gap is left behind.
          Animated.timing(margin, { toValue: -gap, duration: timing.collapse, ...settings }),
        ]),
      ]);
      animation.start(({ finished }) => {
        if (finished) {
          gone.current();
        }
      });
      return () => animation.stop();
    }
    // Back again: open the space, then show the row.
    const duration = timing.fade === 0 ? 0 : timing.collapse;
    const animation = Animated.parallel([
      Animated.timing(height, { toValue: measured.current, duration, ...settings }),
      Animated.timing(margin, { toValue: 0, duration, ...settings }),
      Animated.timing(opacity, { toValue: 1, duration, ...settings }),
      Animated.timing(x, { toValue: 0, duration, ...settings }),
    ]);
    animation.start(({ finished }) => {
      if (finished) {
        setFixed(false);
      }
    });
    return () => animation.stop();
  }, [leaving]);

  // Reduce Motion turned on halfway: end where it was going, at once.
  useEffect(() => {
    if (reduced && leaving) {
      gone.current();
    }
  }, [reduced]);

  function onLayout(event: LayoutChangeEvent) {
    if (!fixed) {
      measured.current = event.nativeEvent.layout.height;
    }
  }

  return (
    <Animated.View
      onLayout={onLayout}
      // A row on its way out can't be pressed again or read out.
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityElementsHidden={leaving}
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
      aria-hidden={leaving}
      style={[
        {
          opacity: shown,
          transform: [{ translateX: x }],
        },
        fixed && { height, marginTop: margin, overflow: 'hidden' },
      ]}
    >
      {children}
    </Animated.View>
  );
}
