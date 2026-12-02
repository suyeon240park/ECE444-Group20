import { StyleSheet, Text } from 'react-native';

import PressableScale from './PressableScale';

/** Back to the previous screen; the same button on every screen but home. */
export default function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      hitSlop={8}
      style={styles.button}
    >
      <Text style={styles.text}>‹ Back</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  text: { color: '#1b7f3b', fontSize: 16, fontWeight: '600' },
});
