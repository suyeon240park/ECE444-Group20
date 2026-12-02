import { useEffect, useLayoutEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { barStart, DURATION, DV_TICKS, dvBarFraction } from '../motionRules';

/** One colour for every nutrient, whatever its value: the bar shows an amount, not a verdict. */
export const BAR_COLOUR = '#6b7570';
const TRACK_COLOUR = '#e6e9e6';
const TICK_COLOUR = '#2f3532';

/** Waits for the card it is in to start coming in. */
const BAR_DELAY = 150;

/**
 * A thin bar for one %DV, filling once from 0 when first drawn, with marks at 5% and 15%. It
 * stops at 100%; the text beside it keeps the real number. Screen readers skip it, since that
 * text already says the number. Full at once under Reduce Motion.
 */
export default function DvBar({ percent }: { percent: number }) {
  const reduced = useReducedMotion();
  const fraction = dvBarFraction(percent);
  const [fill] = useState(() => new Animated.Value(barStart(reduced)));

  useLayoutEffect(() => {
    if (barStart(reduced) === 1) {
      return;
    }
    Animated.timing(fill, {
      toValue: 1,
      duration: DURATION.bar,
      delay: BAR_DELAY,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    }).start();
  }, []);

  // Reduce Motion turned on halfway: full at once.
  useEffect(() => {
    if (reduced) {
      fill.stopAnimation();
      fill.setValue(1);
    }
  }, [reduced]);

  return (
    <View
      style={styles.track}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Animated.View
        style={[styles.fill, { width: `${fraction * 100}%`, transform: [{ scaleX: fill }] }]}
      />
      {DV_TICKS.map((tick) => (
        <View key={tick.percent} style={[styles.tick, { left: `${tick.percent}%` }]} />
      ))}
    </View>
  );
}

/** The key to the marks, once per list. Screen readers skip it with the bars it describes. */
export function DvTickKey({ text }: { text: string }) {
  return (
    <View
      style={styles.key}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <View style={styles.keyTick} />
      <Text style={styles.keyText}>Marks on the bars: {text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 6,
    marginVertical: 4,
    borderRadius: 3,
    backgroundColor: TRACK_COLOUR,
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 3,
    backgroundColor: BAR_COLOUR,
    // Grows from the left edge.
    transformOrigin: 'left',
  },
  tick: {
    position: 'absolute',
    top: -3,
    width: 2,
    height: 12,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: TICK_COLOUR,
  },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyTick: { width: 2, height: 12, borderRadius: 1, backgroundColor: TICK_COLOUR },
  keyText: { color: '#555', fontSize: 12 },
});
