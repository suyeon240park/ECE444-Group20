import { Fragment, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { dvMeaning, sourcesLayout } from '../motionRules';

import type {
  ExplanationText,
  NutrientExplanationResult,
  NutrientExplanationRow,
} from '../nutrientExplanations';
import { formatAmount } from '../packageNutrition';
import DvBar, { DvBarIntro } from './DvBar';
import PressableScale from './PressableScale';
import Reveal from './Reveal';

type Props = { result: NutrientExplanationResult };

/**
 * Each nutrient with its per-serving %DV, Health Canada's "a little" / "a lot" reading,
 * and its sourced explanation (#37, F3). Each %DV has a line saying it in words and a 0-100% bar
 * in one neutral colour, with the "a lot" part shaded and numbered marks at 5% and 15%; one
 * sentence above the first bar says what the bars show. No overall score is shown, and no colour
 * says good or bad.
 */
export default function NutrientExplanationList({ result }: Props) {
  const definition = result.daily_value_definition;
  const firstBar = result.rows.findIndex((row) => row.daily_value !== null);
  return (
    <View style={styles.container}>
      {result.basis_note ? <Text style={styles.basisNote}>{result.basis_note}</Text> : null}
      {definition ? (
        <View style={styles.definition}>
          <Text style={styles.definitionTerm}>{definition.term}</Text>
          <Text style={styles.body}>{definition.text}</Text>
          <Sources text={definition} />
        </View>
      ) : null}
      {result.rows.map((row, index) => (
        <Fragment key={row.name}>
          {index === firstBar ? <DvBarIntro /> : null}
          <NutrientCard row={row} basisLabel={result.basis_label} />
        </Fragment>
      ))}
    </View>
  );
}

function NutrientCard({
  row,
  basisLabel,
}: {
  row: NutrientExplanationRow;
  basisLabel: string | null;
}) {
  const dv = row.daily_value;
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.name}>{row.display_name}</Text>
        <View style={styles.amountBox}>
          <Text style={styles.amount}>
            {row.value ? formatAmount(row.value.amount, row.value.unit) : row.status_text}
          </Text>
          {row.value && basisLabel ? <Text style={styles.basis}>{basisLabel}</Text> : null}
        </View>
      </View>
      {dv ? (
        <View style={styles.dvBox}>
          <Text style={styles.dvPercent}>
            {dvMeaning(dv.display_percent, dv.interpretation_text)}
            {dv.label ? <Text style={styles.dvOrigin}>{` — ${dv.label}`}</Text> : null}
          </Text>
          <DvBar percent={dv.display_percent} />
        </View>
      ) : null}
      {row.status === 'needs_confirmation' ? (
        <Text style={styles.warning}>{row.status_text}</Text>
      ) : null}
      {row.what_it_is ? <Explanation text={row.what_it_is} /> : null}
      {row.how_to_read ? <Explanation text={row.how_to_read} /> : null}
      {row.explanation_message ? <Text style={styles.muted}>{row.explanation_message}</Text> : null}
    </View>
  );
}

function Explanation({ text }: { text: ExplanationText }) {
  return (
    <View style={styles.explanation}>
      <Text style={styles.body}>{text.text}</Text>
      <Sources text={text} />
    </View>
  );
}

/** One source is shown as it is; several sit behind a "Sources (N)" toggle, closed at first. */
function Sources({ text }: { text: ExplanationText }) {
  const [open, setOpen] = useState(false);
  const count = text.sources.length;
  const layout = sourcesLayout(count);
  if (layout === 'none') {
    return null;
  }
  const links = (
    <View style={styles.sources}>
      {text.sources.map((source) => (
        <Text
          key={source.id}
          accessibilityRole="link"
          style={styles.link}
          onPress={() => void Linking.openURL(source.url)}
        >
          Source: {source.publisher}, {source.title}
        </Text>
      ))}
    </View>
  );
  if (layout === 'inline') {
    return links;
  }
  return (
    <View style={styles.sourcesGroup}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Sources (${count})`}
        accessibilityHint={open ? 'Hides the links' : 'Shows the links'}
        accessibilityState={{ expanded: open }}
        // The web reads only this one.
        aria-expanded={open}
        onPress={() => setOpen((value) => !value)}
        hitSlop={8}
        style={styles.sourcesToggle}
      >
        <Text style={styles.sourcesToggleText}>
          Sources ({count}) {open ? '▴' : '▾'}
        </Text>
      </PressableScale>
      <Reveal open={open} style={styles.sourcesOpen}>
        {links}
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 12 },
  definition: { backgroundColor: '#f1faf3', borderRadius: 8, padding: 12, gap: 4 },
  definitionTerm: { fontWeight: '600', color: '#1a1a1a' },
  card: { borderWidth: 1, borderColor: '#e2e5e2', borderRadius: 8, padding: 12, gap: 6 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { fontWeight: '600', color: '#1a1a1a', flexShrink: 1 },
  amountBox: { alignItems: 'flex-end' },
  amount: { color: '#1a1a1a', fontWeight: '600' },
  basis: { color: '#555', fontSize: 12 },
  basisNote: {
    color: '#7a4b00',
    backgroundColor: '#fff6e5',
    borderRadius: 8,
    padding: 12,
    lineHeight: 20,
  },
  dvBox: { gap: 2 },
  dvPercent: { color: '#1a1a1a', fontWeight: '500' },
  dvOrigin: { color: '#555', fontWeight: '400' },
  warning: { color: '#7a4b00' },
  explanation: { gap: 2 },
  body: { color: '#333', lineHeight: 20 },
  sources: { gap: 2 },
  sourcesGroup: { gap: 4, alignItems: 'flex-start' },
  sourcesToggle: { paddingVertical: 4 },
  sourcesOpen: { alignSelf: 'stretch' },
  sourcesToggleText: { color: '#1b7f3b', fontSize: 12, fontWeight: '600' },
  link: { color: '#1b7f3b', fontSize: 12, textDecorationLine: 'underline' },
  muted: { color: '#777' },
});
