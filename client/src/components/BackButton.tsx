import { Pressable, StyleSheet, Text } from 'react-native';

/** Back to the previous screen; the same button on every screen but home. */
export default function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.dim]}
    >
      <Text style={styles.text}>‹ Back</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  dim: { opacity: 0.6 },
  text: { color: '#1b7f3b', fontSize: 16, fontWeight: '600' },
});
