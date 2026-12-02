import { useLayoutEffect, useState } from 'react';
import { Animated, Modal, StyleSheet, Text, View } from 'react-native';

import { EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { dialogEntrance } from '../motionRules';
import PressableScale from './PressableScale';

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** A question before something is lost. Unlike Alert, it also works on the web. */
export default function ConfirmDialog(props: Props) {
  // The card settles in from a little smaller while the backdrop fades; at once under Reduce
  // Motion. Opacity is left to the Modal's own fade.
  const reduced = useReducedMotion();
  const [from] = useState(() => dialogEntrance(reduced));
  const [scale] = useState(() => new Animated.Value(from.scale));
  useLayoutEffect(() => {
    if (from.duration === 0) {
      return;
    }
    const animation = Animated.timing(scale, {
      toValue: 1,
      duration: from.duration,
      easing: EASING.enter,
      useNativeDriver: USE_NATIVE_DRIVER,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, []);

  return (
    // Android's Back closes the question, like the cancel button.
    <Modal visible transparent animationType="fade" onRequestClose={props.onCancel}>
      <View style={styles.backdrop}>
        <Animated.View
          style={[styles.card, { transform: [{ scale }] }]}
          accessibilityViewIsModal
        >
          <Text style={styles.title}>{props.title}</Text>
          <Text style={styles.message}>{props.message}</Text>
          <View style={styles.buttons}>
            <PressableScale
              accessibilityRole="button"
              onPress={props.onCancel}
              style={[styles.button, styles.secondary]}
            >
              <Text style={styles.secondaryText}>{props.cancelLabel}</Text>
            </PressableScale>
            <PressableScale
              accessibilityRole="button"
              onPress={props.onConfirm}
              style={[styles.button, styles.danger]}
            >
              <Text style={styles.dangerText}>{props.confirmLabel}</Text>
            </PressableScale>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    gap: 12,
    padding: 20,
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  title: { fontSize: 18, fontWeight: '600', color: '#1a1a1a' },
  message: { color: '#555', lineHeight: 20 },
  buttons: { flexDirection: 'row', gap: 12 },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondary: { backgroundColor: '#fff', borderColor: '#1b7f3b' },
  secondaryText: { color: '#1b7f3b', fontWeight: '600' },
  danger: { backgroundColor: '#b3261e', borderColor: '#b3261e' },
  dangerText: { color: '#fff', fontWeight: '600' },
});
