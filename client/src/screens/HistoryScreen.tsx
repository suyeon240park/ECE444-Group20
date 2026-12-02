import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import PressableScale from '../components/PressableScale';
import StatusCard from '../components/StatusCard';
import { formatLocalDate } from '../format';
import { HISTORY_LIMIT, type History, type HistoryEntry } from '../history';

type Props = {
  history: Pick<History, 'list' | 'remove' | 'clear'>;
  onOpen: (entry: HistoryEntry) => void;
  /** False while a past scan is open over the list; it is read again on the way back. */
  visible: boolean;
};

type ListState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; entries: HistoryEntry[] };

/** The name to list an entry by, in the same words as its results page. */
function entryTitle(entry: HistoryEntry): string {
  return entry.analysis.result === 'nutrition_only'
    ? 'Nutrition-only result'
    : (entry.name ?? 'Unnamed product');
}

/** The results saved on this device, newest first. */
export default function HistoryScreen({ history, onOpen, visible }: Props) {
  const [state, setState] = useState<ListState>({ kind: 'loading' });
  // In the page, not an Alert: on the web, Alert shows nothing.
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function load() {
    return history.list().then(
      (entries) => setState({ kind: 'ready', entries }),
      () => setState({ kind: 'error' }),
    );
  }

  useEffect(() => {
    if (visible) {
      setConfirmingClear(false);
      void load();
    }
  }, [visible]);

  /** Run a change, then show what is really left, whether or not it worked. */
  async function change(work: Promise<void>, failed: string) {
    setProblem(null);
    setConfirmingClear(false);
    try {
      await work;
    } catch {
      setProblem(failed);
    }
    await load();
  }

  const entries = state.kind === 'ready' ? state.entries : [];

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.heading} accessibilityRole="header">
          Past scans
        </Text>
        <Text style={styles.help}>
          {`The last ${HISTORY_LIMIT} results, saved on this device only. No photos are kept.`}
        </Text>

        {problem ? <StatusCard kind="error" title={problem} message="Please try again." /> : null}

        {state.kind === 'loading' ? (
          <StatusCard kind="loading" message="Loading past scans…" />
        ) : null}

        {state.kind === 'error' ? (
          <StatusCard
            kind="error"
            title="Couldn't load past scans"
            message="This device's storage didn't answer. You can still scan products."
            actions={[{ label: 'Try again', onPress: () => void load(), primary: true }]}
          />
        ) : null}

        {state.kind === 'ready' && entries.length === 0 ? (
          <Text style={styles.empty}>No past scans yet. Products you scan will appear here.</Text>
        ) : null}

        {entries.map((entry) => {
          const title = entryTitle(entry);
          const date = formatLocalDate(entry.savedAt);
          const details = [
            ...(entry.brand ? [entry.brand] : []),
            ...(entry.confirmedFromPhoto ? ['Includes values from your photo'] : []),
            `Saved ${date}`,
          ];
          return (
            <View key={entry.id} style={styles.row}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`Open ${[title, ...details].join(', ')}`}
                onPress={() => onOpen(entry)}
                style={styles.open}
              >
                <Text style={styles.name}>{title}</Text>
                {details.map((line) => (
                  <Text key={line} style={styles.meta}>
                    {line}
                  </Text>
                ))}
              </PressableScale>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${title}, saved ${date}`}
                onPress={() => void change(history.remove(entry.id), "Couldn't remove that result")}
                style={({ pressed }) => [styles.remove, pressed && styles.dim]}
              >
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            </View>
          );
        })}

        {entries.length > 0 && !confirmingClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear all past scans"
            onPress={() => setConfirmingClear(true)}
            style={({ pressed }) => [styles.clear, pressed && styles.dim]}
          >
            <Text style={styles.removeText}>Clear all</Text>
          </Pressable>
        ) : null}

        {entries.length > 0 && confirmingClear ? (
          <StatusCard
            kind="notice"
            title="Clear all past scans?"
            message="Every saved result is removed from this device. This can't be undone."
            actions={[
              {
                label: 'Yes, clear all',
                onPress: () => void change(history.clear(), "Couldn't clear past scans"),
                primary: true,
              },
              { label: 'Keep them', onPress: () => setConfirmingClear(false) },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 16 },
  dim: { opacity: 0.6 },
  card: {
    alignSelf: 'stretch',
    gap: 12,
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e5e2',
    backgroundColor: '#fff',
  },
  heading: { fontSize: 18, fontWeight: '600', color: '#1a1a1a' },
  help: { color: '#555', lineHeight: 20 },
  empty: { color: '#555', paddingVertical: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e5e2',
    paddingTop: 12,
  },
  open: { flex: 1, gap: 2, paddingVertical: 4 },
  name: { fontSize: 16, fontWeight: '600', color: '#1b7f3b' },
  meta: { color: '#555', fontSize: 13 },
  remove: { paddingVertical: 14, paddingHorizontal: 8 },
  removeText: { color: '#b3261e', fontWeight: '600' },
  clear: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#b3261e',
    alignItems: 'center',
  },
});
