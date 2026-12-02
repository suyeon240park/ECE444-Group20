import { useEffect, useRef, useState } from 'react';
import { Animated, PixelRatio, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { useFirstInView } from './InViewport';
import {
  BAR_OPEN_DELAY,
  barStart,
  DURATION,
  DV_BAR_INTRO,
  DV_TICKS,
  dvBarCapped,
  dvBarFraction,
  dvCapLabel,
  dvScaleLabelPlaces,
} from '../motionRules';

/** One colour for every nutrient, whatever its value: the bar shows an amount, not a verdict. */
export const BAR_COLOUR = '#6b7570';
/** The empty part of the bar. */
const TRACK_COLOUR = '#e6e9e6';
const TICK_COLOUR = '#2f3532';
/** The thin light edge that keeps a mark visible where the fill crosses it. */
const TICK_EDGE = '#ffffff';
const LABEL_COLOUR = '#555';

const LABEL_SIZE = 11;
/** A generous guess at one character's width in the label font, for placing the numbers. */
const LABEL_CHAR_WIDTH = LABEL_SIZE * 0.66;

/**
 * One %DV on a 0-100% bar: the fill in one neutral grey, filling once from 0 the first time it
 * scrolls into view (or on mount outside a tracked scroll view), over an empty track: just two
 * shades. Marks at 5% and 15% have a light edge so they show over the fill too, with their
 * numbers under them, and the ends read "0" and "100%". A value over 100% fills the bar and gets a "177% ▸" marker; the text above
 * keeps the real number. Screen readers skip it, since that text says everything. Full at once
 * under Reduce Motion.
 */
export default function DvBar({ percent }: { percent: number }) {
  const reduced = useReducedMotion();
  const fraction = dvBarFraction(percent);
  const capped = dvBarCapped(percent);
  const [fill] = useState(() => new Animated.Value(barStart(reduced)));
  const [width, setWidth] = useState(0);

  const trackRef = useRef<ViewInstance>(null);

  // Empty until it first shows on screen, then fills once; never again after that.
  useFirstInView(trackRef, barStart(reduced) === 0, BAR_OPEN_DELAY, (delay) => {
    Animated.timing(fill, {
      toValue: 1,
      duration: DURATION.bar,
      delay,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    }).start();
  });

  // Reduce Motion turned on halfway: full at once.
  useEffect(() => {
    if (reduced) {
      fill.stopAnimation();
      fill.setValue(1);
    }
  }, [reduced]);

  const labels =
    width > 0 ? dvScaleLabelPlaces(width, LABEL_CHAR_WIDTH * PixelRatio.getFontScale()) : [];

  return (
    <View
      style={styles.container}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View ref={trackRef} style={styles.trackArea} collapsable={false}>
        <View style={styles.track}>
          <Animated.View
            style={[styles.fill, { width: `${fraction * 100}%`, transform: [{ scaleX: fill }] }]}
          />
        </View>
        {DV_TICKS.map((tick) => (
          <View key={tick.percent} style={[styles.tick, { left: `${tick.percent}%` }]}>
            <View style={styles.tickCore} />
          </View>
        ))}
      </View>
      <View style={styles.scale}>
        {labels.map((label) => (
          <Text
            key={label.text}
            numberOfLines={1}
            style={[styles.scaleLabel, { left: label.left, width: label.width }]}
          >
            {label.text}
          </Text>
        ))}
      </View>
      {capped ? (
        <View style={styles.capRow}>
          <View style={styles.cap}>
            <Text style={styles.capText}>{dvCapLabel(percent)}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** What the bars mean, said once above the first one. The bars' own text repeats nothing of it. */
export function DvBarIntro() {
  return <Text style={styles.intro}>{DV_BAR_INTRO}</Text>;
}

const TRACK_HEIGHT = 10;
const TICK_OVERHANG = 4;

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', marginTop: 2 },
  trackArea: {
    height: TRACK_HEIGHT + TICK_OVERHANG * 2,
    justifyContent: 'center',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: TRACK_COLOUR,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: BAR_COLOUR,
    // Grows from the left edge.
    transformOrigin: 'left',
  },
  tick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 4,
    marginLeft: -2,
    borderRadius: 1,
    backgroundColor: TICK_EDGE,
    alignItems: 'center',
  },
  tickCore: { flex: 1, width: 2, borderRadius: 1, backgroundColor: TICK_COLOUR },
  scale: { height: LABEL_SIZE + 5 },
  scaleLabel: {
    position: 'absolute',
    top: 0,
    color: LABEL_COLOUR,
    fontSize: LABEL_SIZE,
    textAlign: 'center',
  },
  capRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 2 },
  cap: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: TICK_COLOUR,
  },
  capText: { color: '#ffffff', fontSize: LABEL_SIZE, fontWeight: '600' },
  intro: { color: '#333', lineHeight: 20 },
});
