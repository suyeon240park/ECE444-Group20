import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { EASING, PRESS_SPRING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { DURATION, PRESS_SCALE } from '../motionRules';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A Pressable that shrinks a little while held and springs back. It is one view, so layout
 * styles (flex, width, alignSelf) work as on a Pressable; a transform in `style` would not.
 * Under Reduce Motion it dims instead.
 */
export default function PressableScale({
  style,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: PressableProps) {
  const reduced = useReducedMotion();
  const [held, setHeld] = useState(false);
  const pressed = held && !disabled;
  const [scale] = useState(() => new Animated.Value(1));
  const atRest = useRef(true);

  // Disabled while held: the end of that press may never be reported.
  useEffect(() => {
    if (disabled) {
      setHeld(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (reduced) {
      scale.setValue(1);
      atRest.current = true;
    } else if (pressed) {
      atRest.current = false;
      Animated.timing(scale, {
        toValue: PRESS_SCALE,
        duration: DURATION.pressIn,
        easing: EASING.enter,
        useNativeDriver: USE_NATIVE_DRIVER,
        isInteraction: false,
      }).start();
    } else if (!atRest.current) {
      atRest.current = true;
      Animated.spring(scale, {
        toValue: 1,
        ...PRESS_SPRING,
        useNativeDriver: USE_NATIVE_DRIVER,
        isInteraction: false,
      }).start();
    }
  }, [pressed, reduced, scale]);

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(event) => {
        setHeld(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setHeld(false);
        onPressOut?.(event);
      }}
      style={[
        typeof style === 'function' ? style({ pressed }) : style,
        pressed && (reduced ? styles.dim : styles.slightDim),
        { transform: [{ scale }] },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.6 },
  slightDim: { opacity: 0.85 },
});
