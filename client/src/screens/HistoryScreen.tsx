import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';

import CardRise from '../components/CardRise';
import PressableScale from '../components/PressableScale';
import RemovableRow from '../components/RemovableRow';
import StatusCard from '../components/StatusCard';
import { formatLocalDate } from '../format';
import { HISTORY_LIMIT, type History, type HistoryEntry } from '../history';
import { EASING, useReducedMotion } from '../motion';
import { clearFadeDuration, playsHistoryEntrance } from '../motionRules';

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

/** The space between the parts of the page, rows included. */
const GAP = 12;

/** The name to list an entry by, in the same words as its results page. */
function entryTitle(entry: HistoryEntry): string {
  return entry.analysis.result === 'nutrition_only'
    ? 'Nutrition-only result'
    : (entry.name ?? 'Unnamed product');
}

function without(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(set);
  next.delete(id);
  return next;
}

/** The results saved on this device, newest first. */
export default function HistoryScreen({ history, onOpen, visible }: Props) {
  const reduced = useReducedMotion();
  const [state, setState] = useState<ListState>({ kind: 'loading' });
  // In the page, not an Alert: on the web, Alert shows nothing.
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Rows fading away after Remove; each is already removed from storage, or on its way.
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(() => new Set());
  // Every row fading out together after "Clear all".
  const [clearing, setClearing] = useState(false);
  const [listOpacity] = useState(() => new Animated.Value(1));

  // Rows come in one after another only in the first list after the page opens, not when it
  // is shown again on the way back from a saved result.
  const firstList = useRef(true);
  const playEntrance = playsHistoryEntrance(firstList.current);
  useEffect(() => {
    if (state.kind === 'ready') {
      firstList.current = false;
    }
  }, [state]);

  /** Show what is really saved. `then` runs in the same update, so both show at once. */
  function load(then?: () => void) {
    return history.list().then(
      (entries) => {
        setState({ kind: 'ready', entries });
        then?.();
      },
      () => {
        setState({ kind: 'error' });
        then?.();
      },
    );
  }

  useEffect(() => {
    if (visible) {
      setConfirmingClear(false);
      void load();
    }
  }, [visible]);

  // Once the list after "Clear all" is drawn, anything still in it is shown again.
  useLayoutEffect(() => {
    if (!clearing) {
      listOpacity.stopAnimation();
      listOpacity.setValue(1);
    }
  }, [clearing, state]);

  /**
   * Remove one at once, while its row fades away. If that fails, the row comes back, the
   * error shows, and the list is read again.
   */
  function remove(entry: HistoryEntry, title: string) {
    setProblem(null);
    setConfirmingClear(false);
    setLeaving((now) => new Set(now).add(entry.id));
    history.remove(entry.id).then(
      () => AccessibilityInfo.announceForAccessibility(`Removed ${title}`),
      () => {
        setProblem("Couldn't remove that result");
        setLeaving((now) => without(now, entry.id));
        void load();
      },
    );
  }

  /** A removed row has faded away: drop it from the list. */
  function dropRow(id: string) {
    setState((now) =>
      now.kind === 'ready'
        ? { kind: 'ready', entries: now.entries.filter((other) => other.id !== id) }
        : now,
    );
    setLeaving((now) => without(now, id));
  }

  /** Clear at once, while every row fades out together; then show what is really left. */
  function clearAll() {
    setProblem(null);
    setConfirmingClear(false);
    setClearing(true);
    const work = history.clear();
    const faded = new Promise<void>((resolve) => {
      const duration = clearFadeDuration(reduced);
      if (duration === 0) {
        listOpacity.setValue(0);
        resolve();
        return;
      }
      Animated.timing(listOpacity, {
        toValue: 0,
        duration,
        easing: EASING.enter,
        useNativeDriver: false,
        isInteraction: false,
      }).start(() => resolve());
    });
    work.then(
      () => faded.then(() => load(() => setClearing(false))),
      () => {
        setProblem("Couldn't clear past scans");
        void load(() => setClearing(false));
      },
    );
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

        {entries.map((entry, index) => {
          const title = entryTitle(entry);
          const date = formatLocalDate(entry.savedAt);
          const details = [
            ...(entry.brand ? [entry.brand] : []),
            ...(entry.confirmedFromPhoto ? ['Includes values from your photo'] : []),
            `Saved ${date}`,
          ];
          return (
            <RemovableRow
              key={entry.id}
              leaving={leaving.has(entry.id)}
              onGone={() => dropRow(entry.id)}
              gap={GAP}
              listOpacity={listOpacity}
            >
              <CardRise index={index} play={playEntrance}>
                <View style={styles.row}>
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
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${title}, saved ${date}`}
                    onPress={() => remove(entry, title)}
                    style={styles.remove}
                  >
                    <Text style={styles.removeText}>Remove</Text>
                  </PressableScale>
                </View>
              </CardRise>
            </RemovableRow>
          );
        })}

        {entries.length > 0 && !confirmingClear && !clearing ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Clear all past scans"
            onPress={() => setConfirmingClear(true)}
            style={styles.clear}
          >
            <Text style={styles.removeText}>Clear all</Text>
          </PressableScale>
        ) : null}

        {entries.length > 0 && confirmingClear && !clearing ? (
          <StatusCard
            kind="notice"
            title="Clear all past scans?"
            message="Every saved result is removed from this device. This can't be undone."
            actions={[
              { label: 'Yes, clear all', onPress: clearAll, primary: true },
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
  card: {
    alignSelf: 'stretch',
    gap: GAP,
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
