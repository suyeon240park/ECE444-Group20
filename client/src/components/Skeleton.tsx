import { Animated, StyleSheet, View, type DimensionValue } from 'react-native';

import { usePulse } from '../motion';

/** One grey bar standing in for a line of text. */
function Bar({ width, height = 14 }: { width: DimensionValue; height?: number }) {
  return <View style={[styles.bar, { width, height }]} />;
}

/** A card shaped like a results-page section: a title, then lines. */
function Card({ title, lines }: { title: DimensionValue; lines: DimensionValue[] }) {
  return (
    <View style={styles.card}>
      <Bar width={title} height={20} />
      {lines.map((width, index) => (
        <Bar key={index} width={width} />
      ))}
    </View>
  );
}

const NUTRITION_ROWS = 6;

/**
 * Grey placeholders in the shape of the results page (product, nutrition table, two sections),
 * shown while a product is looked up. They breathe gently, or stay still under Reduce Motion.
 * Screen readers skip them: the loading text beside them says what is happening.
 */
export default function ResultsSkeleton() {
  const opacity = usePulse();
  return (
    <Animated.View
      style={[styles.container, { opacity }]}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <View style={styles.card}>
        <Bar width="60%" height={22} />
        <Bar width="35%" />
        <Bar width="45%" height={12} />
        <Bar width="70%" height={12} />
      </View>

      <View style={styles.card}>
        <Bar width="30%" height={20} />
        <Bar width="85%" />
        <View style={styles.table}>
          {Array.from({ length: NUTRITION_ROWS }, (_, index) => (
            <View key={index} style={[styles.row, index > 0 && styles.rowLine]}>
              <Bar width="40%" />
              <Bar width="18%" />
            </View>
          ))}
        </View>
      </View>

      <Card title="45%" lines={['100%', '90%', '65%']} />
      <Card title="30%" lines={['95%', '80%']} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 20 },
  // The same frame as a results-page Section.
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e5e2',
    backgroundColor: '#fff',
  },
  bar: { borderRadius: 6, backgroundColor: '#e7eae7' },
  table: { gap: 0 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: '#f0f2f0' },
});
