import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Fire and forget: a phone without haptics, or with them turned off, just does nothing. */
function play(start: () => Promise<void>) {
  try {
    start().catch(() => undefined);
  } catch {
    // The same: the action itself matters, not the tap.
  }
}

/** A light tap for a main action, e.g. taking a photo. */
export function tapHaptic() {
  play(() =>
    // Expo's advice for Android: its own effects, rather than running the vibrator.
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  );
}

/** A tick for switching something on or off. */
export function selectionHaptic() {
  play(() =>
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Clock_Tick)
      : Haptics.selectionAsync(),
  );
}
