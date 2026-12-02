import { Linking, StyleSheet, Text, View } from 'react-native';

type Props = {
  /** The product name, or "Nutrition-only result" when no product was identified. */
  title: string;
  /** The brand, or what a nutrition-only result shows. */
  subtitle: string;
  /** Barcode and data-source lines, smaller, under a thin rule. */
  meta: string[];
  /** The product's page on Open Food Facts, when there is one. */
  sourceUrl?: string | null;
};

/** The start of the results page: what the product is, then where the data came from. */
export default function ProductHeader({ title, subtitle, meta, sourceUrl }: Props) {
  return (
    <View style={styles.panel}>
      <View style={styles.identity}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.meta}>
        {meta.map((line) => (
          <Text key={line} style={styles.metaText}>
            {line}
          </Text>
        ))}
        {sourceUrl ? (
          <Text
            accessibilityRole="link"
            style={styles.link}
            onPress={() => void Linking.openURL(sourceUrl)}
          >
            View this product on Open Food Facts
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf: 'stretch',
    gap: 12,
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cfe6d6',
    backgroundColor: '#eef7f0',
  },
  identity: { gap: 4 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: '#1a1a1a' },
  subtitle: { fontSize: 16, lineHeight: 22, color: '#2f4a37' },
  meta: {
    gap: 2,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#cfe6d6',
  },
  metaText: { color: '#555', fontSize: 13, lineHeight: 18 },
  link: { color: '#1b7f3b', fontSize: 13, lineHeight: 18, textDecorationLine: 'underline' },
});
