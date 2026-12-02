import { useEffect, useLayoutEffect, useState } from 'react';
import { Animated, PixelRatio, StyleSheet, Text, View } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import {
  barStart,
  DURATION,
  DV_BAR_INTRO,
  DV_LOT_ZONE_LABEL,
  DV_TICKS,
  dvBarCapped,
  dvBarFraction,
  dvCapLabel,
  dvScaleLabelPlaces,
  dvZoneFractions,
} from '../motionRules';

/** One colour for every nutrient, whatever its value: the bar shows an amount, not a verdict. */
export const BAR_COLOUR = '#6b7570';
const TRACK_COLOUR = '#f2f4f2';
/** The "a lot" part of the track: a light neutral shade, not a warning colour. */
const ZONE_COLOUR = '#c9d0cb';
const ZONE_EDGE = '#aab2ac';
const TICK_COLOUR = '#2f3532';
/** The thin light edge that keeps a mark visible where the fill crosses it. */
const TICK_EDGE = '#ffffff';
const LABEL_COLOUR = '#555';

const LABEL_SIZE = 11;
/** A generous guess at one character's width in the label font, for placing the numbers. */
const LABEL_CHAR_WIDTH = LABEL_SIZE * 0.66;

/** Waits for the card it is in to start coming in. */
const BAR_DELAY = 150;

/**
 * One %DV on a 0-100% bar: the fill in one neutral grey, filling once from 0 when first drawn,
 * over a track whose "a lot" part (15% or more) is lightly shaded. Marks at 5% and 15% have a
 * light edge so they show over the fill too, with their numbers under them, and the ends read
 * "0" and "100%". A value over 100% fills the bar and gets a "177% ▸" marker; the text above
 * keeps the real number. Screen readers skip it, since that text says everything. Full at once
 * under Reduce Motion.
 */
export default function DvBar({ percent }: { percent: number }) {
  const reduced = useReducedMotion();
  const fraction = dvBarFraction(percent);
  const capped = dvBarCapped(percent);
  const zone = dvZoneFractions();
  const [fill] = useState(() => new Animated.Value(barStart(reduced)));
  const [width, setWidth] = useState(0);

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
      <View style={styles.trackArea}>
        <View style={styles.track}>
          <View
            style={[styles.zone, { left: `${zone.left * 100}%`, width: `${zone.width * 100}%` }]}
          />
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
      <View style={styles.zoneRow}>
        <View style={[styles.zoneKey, { marginLeft: `${zone.left * 100}%` }]}>
          <View style={styles.zoneSwatch} />
          <Text style={styles.zoneLabel}>{DV_LOT_ZONE_LABEL}</Text>
        </View>
        {capped ? (
          <View style={styles.cap}>
            <Text style={styles.capText}>{dvCapLabel(percent)}</Text>
          </View>
        ) : null}
      </View>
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
  zone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: ZONE_COLOUR,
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
  zoneRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 4,
    marginTop: 2,
  },
  zoneKey: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  zoneSwatch: {
    width: 12,
    height: 8,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: ZONE_EDGE,
    backgroundColor: ZONE_COLOUR,
  },
  zoneLabel: { color: LABEL_COLOUR, fontSize: LABEL_SIZE, flexShrink: 1 },
  cap: {
    marginLeft: 'auto',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: TICK_COLOUR,
  },
  capText: { color: '#ffffff', fontSize: LABEL_SIZE, fontWeight: '600' },
  intro: { color: '#333', lineHeight: 20 },
});
