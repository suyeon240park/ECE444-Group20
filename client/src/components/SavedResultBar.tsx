import { useLayoutEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

import { formatLocalDate } from '../format';
import type { HistoryEntry } from '../history';
import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { revealDuration } from '../motionRules';
import StatusCard from './StatusCard';

type Props = {
  entry: HistoryEntry;
  onLookUpAgain: (barcode: string) => void;
};

/** Says that the result below is a saved one and from when, and offers a fresh lookup. */
export default function SavedResultBar({ entry, onLookUpAgain }: Props) {
  const [warning, setWarning] = useState(false);
  const { barcode } = entry;
  const reduced = useReducedMotion();

  // The warning and the plain bar fade in when one replaces the other; at once under Reduce
  // Motion. Nothing moves when the page first shows.
  const [opacity] = useState(() => new Animated.Value(1));
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const duration = revealDuration(reduced);
    opacity.stopAnimation();
    opacity.setValue(duration === 0 ? 1 : 0);
    if (duration === 0) {
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [warning]);

  return (
    <Animated.View style={{ opacity }}>
      {warning && barcode ? (
        <StatusCard
          kind="notice"
          title="Replace the values you confirmed?"
          message="This result includes values you confirmed from a Nutrition Facts photo. Looking it up again replaces them with what the food database has now."
          actions={[
            { label: 'Keep my values', onPress: () => setWarning(false), primary: true },
            { label: 'Look up and replace', onPress: () => onLookUpAgain(barcode) },
          ]}
        />
      ) : (
        <StatusCard
          kind="notice"
          title={`Saved result from ${formatLocalDate(entry.savedAt)}`}
          message={
            barcode
              ? 'This is what the app showed then. The product may have changed since.'
              : 'This is what the app showed then. It has no barcode, so it cannot be looked up again.'
          }
          actions={
            barcode
              ? [
                  {
                    label: 'Look up again',
                    onPress: () =>
                      entry.confirmedFromPhoto ? setWarning(true) : onLookUpAgain(barcode),
                  },
                ]
              : []
          }
        />
      )}
    </Animated.View>
  );
}
