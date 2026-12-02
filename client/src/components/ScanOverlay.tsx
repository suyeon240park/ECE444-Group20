import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import {
  containRect,
  DURATION,
  scanLook,
  type Rect,
  type ScanPhase,
  type Size,
} from '../motionRules';

const GREEN = '#1b7f3b';
const LINE = 2;
const CORNER = 22;
/** How far out the brackets start before closing in. */
const SNAP_FROM = 10;

const CORNERS = [
  { key: 'tl', place: { top: 0, left: 0 }, sides: ['Top', 'Left'], dx: -1, dy: -1 },
  { key: 'tr', place: { top: 0, right: 0 }, sides: ['Top', 'Right'], dx: 1, dy: -1 },
  { key: 'bl', place: { bottom: 0, left: 0 }, sides: ['Bottom', 'Left'], dx: -1, dy: 1 },
  { key: 'br', place: { bottom: 0, right: 0 }, sides: ['Bottom', 'Right'], dx: 1, dy: 1 },
] as const;

type Props = {
  phase: ScanPhase;
  /** The part of the parent the photo covers. The whole parent if not given. */
  frame?: Rect | null;
};

/**
 * Drawn over a photo or the webcam while it is checked for a barcode: a thin line sweeps over
 * it, clipped to it. When a barcode is read, four corner brackets close in with a small check;
 * that only means "barcode read". If none is found the line stops and fades. Under Reduce
 * Motion nothing moves: a still frame instead, and the text beside it says the rest.
 * Screen readers skip it.
 */
export default function ScanOverlay({ phase, frame }: Props) {
  const reduced = useReducedMotion();
  const look = scanLook(phase, reduced);
  const [height, setHeight] = useState(0);
  const [travel] = useState(() => new Animated.Value(0));
  const [line] = useState(() => new Animated.Value(look.sweep ? 1 : 0));
  const [snap] = useState(() => new Animated.Value(look.frame === 'snap' ? 0 : 1));

  useEffect(() => {
    if (!look.sweep || height === 0) {
      Animated.timing(line, {
        toValue: 0,
        duration: reduced ? 0 : DURATION.reducedFade,
        useNativeDriver: USE_NATIVE_DRIVER,
        isInteraction: false,
      }).start();
      return;
    }
    line.setValue(1);
    const settings = {
      duration: DURATION.sweep,
      easing: EASING.swing,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    };
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(travel, { toValue: 1, ...settings }),
        Animated.timing(travel, { toValue: 0, ...settings }),
      ]),
    );
    loop.start();
    // Stopping leaves the line where it is; the branch above then fades it.
    return () => loop.stop();
  }, [look.sweep, height]);

  useEffect(() => {
    if (look.frame !== 'snap') {
      snap.setValue(1);
      return;
    }
    snap.setValue(0);
    Animated.timing(snap, {
      toValue: 1,
      duration: DURATION.snap,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    }).start();
  }, [look.frame]);

  const place: StyleProp<ViewStyle> = frame
    ? { position: 'absolute', left: frame.x, top: frame.y, width: frame.width, height: frame.height }
    : StyleSheet.absoluteFill;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[place, styles.clip]}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      >
        <Animated.View
          style={[
            styles.line,
            {
              opacity: line,
              transform: [
                {
                  translateY: travel.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, Math.max(0, height - LINE)],
                  }),
                },
              ],
            },
          ]}
        />
      </View>

      {look.frame !== 'none' ? (
        <View style={place}>
          {CORNERS.map((corner) => (
            <Animated.View
              key={corner.key}
              style={[
                styles.corner,
                corner.place,
                Object.fromEntries(corner.sides.map((side) => [`border${side}Width`, 3])),
                {
                  opacity: snap,
                  transform: [
                    {
                      translateX: snap.interpolate({
                        inputRange: [0, 1],
                        outputRange: [corner.dx * SNAP_FROM, 0],
                      }),
                    },
                    {
                      translateY: snap.interpolate({
                        inputRange: [0, 1],
                        outputRange: [corner.dy * SNAP_FROM, 0],
                      }),
                    },
                  ],
                },
              ]}
            />
          ))}
          {look.check ? (
            <View style={styles.center}>
              <Animated.View
                style={[
                  styles.check,
                  {
                    opacity: snap,
                    transform: [
                      { scale: snap.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                    ],
                  },
                ]}
              >
                <Text style={styles.checkMark}>✓</Text>
              </Animated.View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

type PreviewProps = {
  uri: string;
  /** Null when nothing is drawn over the photo. */
  phase: ScanPhase | null;
};

/**
 * The photo the person chose, with the scan overlay on the part the photo covers (it is drawn
 * with "contain", so it may not fill the box).
 */
export function ScanPreview({ uri, phase }: PreviewProps) {
  const [box, setBox] = useState<Size | null>(null);
  const [image, setImage] = useState<Size | null>(null);

  useEffect(() => {
    let current = true;
    setImage(null);
    Image.getSize(
      uri,
      (width, height) => {
        if (current) {
          setImage({ width, height });
        }
      },
      // Unknown size: the overlay covers the whole box.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [uri]);

  return (
    <View style={styles.preview}>
      <View
        style={styles.previewInner}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setBox({ width, height });
        }}
      >
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          accessibilityLabel="The photo you chose"
        />
        {phase && box ? <ScanOverlay phase={phase} frame={containRect(box, image)} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  line: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: LINE,
    backgroundColor: GREEN,
  },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: GREEN },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: '#fff', fontSize: 16, fontWeight: '700', lineHeight: 18 },
  preview: {
    height: 220,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e5e2',
    backgroundColor: '#f2f2f2',
    overflow: 'hidden',
  },
  previewInner: { flex: 1 },
});
