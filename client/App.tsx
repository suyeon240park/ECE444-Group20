import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  ScrollView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {
  API_BASE_URL,
  CLIENT_COMMIT,
  fetchHealth,
  shortCommit,
  type HealthResponse,
} from './src/api';
import { fetchAnalysis } from './src/analysisApi';
import BackButton from './src/components/BackButton';
import { useViewportTracker, ViewportProvider } from './src/components/InViewport';
import RiseIn from './src/components/RiseIn';
import ResultsSkeleton from './src/components/Skeleton';
import ConfirmDialog from './src/components/ConfirmDialog';
import SavedResultBar from './src/components/SavedResultBar';
import ScreenTransition from './src/components/ScreenTransition';
import StatusCard from './src/components/StatusCard';
import type { SaveReason } from './src/history';
import { history } from './src/historyStore';

import { findEntry } from './src/ingredientView';
import { isMockName, MOCKS } from './src/mocks';
import { playsResultsEntrance } from './src/motionRules';
import {
  entry,
  nearest,
  popTo,
  push,
  replace,
  showResults,
  stackChange,
  top,
  type Screen,
  type Stack,
} from './src/navigation';
import type { AnalysisResult } from './src/productResult';
import BarcodeScreen from './src/screens/BarcodeScreen';
import ConfirmPhotoValuesScreen from './src/screens/ConfirmPhotoValuesScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import IngredientDetailScreen from './src/screens/IngredientDetailScreen';
import LabelPhotoScreen from './src/screens/LabelPhotoScreen';

import ResultsScreen from './src/screens/ResultsScreen';
import { useBrowserHistory } from './src/useBrowserHistory';

type BackendState =
  | { kind: 'loading' }
  | { kind: 'ok'; health: HealthResponse }
  | { kind: 'error'; message: string };

/** Lookup failures where a Nutrition Facts photo can still show what's in the product. */
const PHOTO_INSTEAD = ['product_not_found', 'upstream_unavailable', 'upstream_timeout'];

/**
 * Development only, on the web: `?preview=complete` (or incomplete, nutrition_only, flagged,
 * multiple_flags, no_flags, sections_unavailable) opens the results page with mock data and no
 * backend (#41).

 */
function previewFromUrl(): AnalysisResult | null {
  if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }
  const name = new URLSearchParams(window.location.search).get('preview');
  return isMockName(name) ? MOCKS[name] : null;
}

export default function App() {
  const [backend, setBackend] = useState<BackendState>({ kind: 'loading' });
  const [stack, setStack] = useState<Stack>(() => {
    const home = entry({ kind: 'scan' });
    const preview = previewFromUrl();
    return preview ? [home, entry({ kind: 'results', analysis: preview })] : [home];
  });
  const current = top(stack);
  const view = current.screen;
  const canGoBack = stack.length > 1;
  // For answers that arrive later: is the screen that asked still the one on top?
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const isOnTop = (id: number) => top(stackRef.current).id === id;

  // How the screen on top got there, for its entrance. Compared with the last stack drawn, so
  // several changes at once count as one.
  const drawnStack = useRef(stack);
  const change = stackChange(drawnStack.current, stack);
  useLayoutEffect(() => {
    drawnStack.current = stack;
  }, [stack]);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  // Lets the %DV bars fill the first time they scroll into view.
  const viewport = useViewportTracker(scrollRef);

  // The confirm screen whose values were edited; leaving it asks first.
  const [touchedId, setTouchedId] = useState<number | null>(null);
  // The question on screen: which visit it is about, and how far back leaving goes.
  const [leaving, setLeaving] = useState<{ id: number; depth: number } | null>(null);
  const asking = leaving !== null && leaving.id === current.id;

  /** Open a screen on top of this one; Back returns here, to the same scroll position. */
  function open(screen: Screen) {
    const next = entry(screen);
    const y = scrollY.current;
    setStack((now) => push(now, current.id, next, y));
    return next.id;
  }

  /**
   * `holdMs`: the scan screen may stay this long to show the barcode was read. The lookup starts
   * at once, and an answer that comes sooner opens at once.
   */
  async function lookUp(barcode: string, reason: SaveReason = 'scan', holdMs = 0) {
    const answer = fetchAnalysis(barcode);
    // Set when the answer came before the hold ended: the results then open at once.
    let early: Awaited<typeof answer> | null = null;
    if (holdMs > 0) {
      const from = current.id;
      early = await Promise.race([
        answer,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), holdMs)),
      ]);
      // The person went elsewhere meanwhile: the answer is not shown or saved.
      if (!isOnTop(from)) {
        return;
      }
    }
    const loading: Screen = { kind: 'loading', barcode, reason };
    let id: number;
    if (view.kind === 'error') {
      // Trying again: the error it answers is not a screen to go back to.
      const next = entry(loading);
      id = next.id;
      setStack((now) => replace(now, current.id, next));
    } else {
      id = open(loading);
    }
    let outcome = early;
    if (outcome === null) {
      outcome = await answer;
      // Ignored, and not saved, if the person has gone back in the meantime.
      if (!isOnTop(id)) {
        return;
      }
    }
    const done = outcome;
    if (done.kind === 'ok') {
      void history.save(done.analysis, reason);
    }
    // With an early answer, the loading screen opened above is replaced before it is drawn.
    setStack((now) =>
      done.kind === 'ok'
        ? showResults(now, id, done.analysis)
        : replace(
            now,
            id,
            entry({
              kind: 'error',
              barcode,
              reason,
              code: done.code,
              message: done.message,
            }),
          ),
    );
  }

  /** Go back until `depth` screens are open. Returns false if it stays, e.g. to ask first. */
  function leaveTo(depth: number): boolean {
    if (asking) {
      setLeaving(null);
      return false;
    }
    if (touchedId === current.id) {
      setLeaving({ id: current.id, depth });
      return false;
    }
    setStack((now) => popTo(now, depth));
    return true;
  }

  const goBack = () => leaveTo(stack.length - 1);
  const scanAnother = () => leaveTo(1);

  useBrowserHistory(stack.length, leaveTo);

  // Android's Back button or gesture. At home it leaves the app, as usual.
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    if (Platform.OS !== 'android' || !canGoBack) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  // A screen opens at the top; going back returns to where it was.
  useEffect(() => {
    const y = current.scrollY;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (y > 0) {
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ y, animated: false }));
    }
  }, [current.id]);

  // The first request after a quiet period wakes the server (#87); scanning waits for it.
  function checkBackend() {
    setBackend({ kind: 'loading' });
    fetchHealth()
      .then((health) => setBackend({ kind: 'ok', health }))
      .catch((error: unknown) =>
        setBackend({ kind: 'error', message: error instanceof Error ? error.message : String(error) }),
      );
  }

  useEffect(checkBackend, []);

  // The results page and the list of past scans stay mounted (hidden) under the screens opened
  // from them, so they are as they were on the way back.
  const results = nearest(stack, 'results');
  const pastScans = nearest(stack, 'history');
  // Loading is as wide as the results whose shape it shows.
  const wide = view.kind === 'results' || view.kind === 'ingredient' || view.kind === 'loading';
  const ingredient =
    view.kind === 'ingredient'
      ? findEntry(view.analysis.ingredients, view.ingredientId)
      : undefined;

  return (

    <View style={styles.root}>
      {canGoBack ? (
        <View style={styles.bar}>
          <View style={[styles.barColumn, wide && styles.columnWide]}>
            <BackButton onPress={goBack} />
          </View>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.page, canGoBack && styles.pageUnderBar]}
        keyboardShouldPersistTaps="handled"
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
          viewport.onScroll();
        }}
        onLayout={viewport.onLayout}
        onContentSizeChange={viewport.onContentSizeChange}
        scrollEventThrottle={16}
      >
        <ViewportProvider tracker={viewport.tracker}>
          <View style={[styles.column, wide && styles.columnWide]}>

            <View style={styles.header}>
              <Text style={styles.title}>What's in My Food?</Text>
              {view.kind === 'scan' ? (
                <Text style={styles.subtitle}>
                  Scan a packaged food's barcode to see its nutrition and ingredients, explained in
                  plain language.
                </Text>
              ) : null}
            </View>

            {view.kind === 'scan' && (
              <ScreenTransition key={current.id} active change={change}>
                {backend.kind === 'loading' && (
                  <StatusCard
                    kind="loading"
                    indicator="pulse"
                    message="Connecting to the server…"
                    slowMessage="Waking the server up. After a quiet period this takes up to a minute; you can scan as soon as it's ready."
                  />
                )}

                {backend.kind === 'error' && (
                  <StatusCard
                    kind="error"
                    title="Can't reach the server"
                    message="Check your internet connection, then try again."
                    actions={[{ label: 'Try again', onPress: checkBackend, primary: true }]}
                  />
                )}

                {/* Only the first home screen after launch comes in this way, not a return to it. */}
                <RiseIn firstLaunch={change === 'none'}>
                  <View style={styles.card}>
                    <BarcodeScreen
                      ready={backend.kind === 'ok'}
                      onBarcode={(barcode, holdMs) => void lookUp(barcode, 'scan', holdMs)}
                      onPhotoInstead={() => open({ kind: 'photo', barcode: null })}
                      onPastScans={() => open({ kind: 'history' })}
                    />
                  </View>
                </RiseIn>
              </ScreenTransition>
            )}

            {pastScans && (
              <ScreenTransition key={pastScans.id} active={view.kind === 'history'} change={change}>
                <HistoryScreen
                  history={history}
                  visible={view.kind === 'history'}
                  onOpen={(saved) => open({ kind: 'results', analysis: saved.analysis, saved })}
                />
              </ScreenTransition>
            )}

            {view.kind === 'loading' && (
              <ScreenTransition key={current.id} active change={change}>
                {/* The text is what screen readers hear; the placeholders under it are skipped. */}
                <StatusCard
                  kind="loading"
                  indicator="none"
                  message={`Looking up barcode ${view.barcode}…`}
                  slowMessage="Still looking. The food database is slow to answer; this can take up to 20 seconds."
                />
                <ResultsSkeleton />
              </ScreenTransition>
            )}

            {view.kind === 'error' && (
              <ScreenTransition key={current.id} active change={change}>
                <StatusCard
                  kind="error"
                  title="Couldn't get the product"
                  message={view.message}
                  actions={[
                    // Looking up a past scan again failed: the saved result is still there.
                    ...(view.reason === 'refresh'
                      ? [{ label: 'Back to the saved result', onPress: goBack, primary: true }]
                      : []),
                    ...(view.reason !== 'refresh' && PHOTO_INSTEAD.includes(view.code)
                      ? [
                          {
                            label: 'Photograph the Nutrition Facts',
                            // No barcode is sent: with no product on screen, the photo gives the
                            // nutrition-only result this screen offers.
                            onPress: () => open({ kind: 'photo', barcode: null }),
                            primary: true,
                          },
                        ]
                      : []),
                    {
                      label: 'Try again',
                      onPress: () => void lookUp(view.barcode, view.reason),
                      primary: view.reason !== 'refresh' && !PHOTO_INSTEAD.includes(view.code),
                    },
                    { label: 'Scan another product', onPress: scanAnother },
                  ]}
                />
              </ScreenTransition>
            )}

            {view.kind === 'photo' && (
              <ScreenTransition key={current.id} active change={change}>
                <View style={styles.card}>
                  <LabelPhotoScreen
                    barcode={view.barcode}
                    onReading={(reading) => open({ kind: 'confirm', reading, barcode: view.barcode })}
                    onScanAnother={scanAnother}
                  />
                </View>
              </ScreenTransition>
            )}

            {view.kind === 'confirm' && (
              <ScreenTransition key={current.id} active change={change}>
                <View style={styles.card}>
                  <ConfirmPhotoValuesScreen
                    reading={view.reading}
                    onAnalyzed={(analysis) => {
                      if (isOnTop(current.id)) {
                        void history.save(analysis, 'photo');
                        setStack((now) => showResults(now, current.id, analysis));
                      }
                    }}
                    onRetake={goBack}
                    onTouched={() => setTouchedId(current.id)}
                    onScanAnother={scanAnother}
                  />
                </View>
              </ScreenTransition>
            )}

            {results && (
              <ScreenTransition key={results.id} active={view.kind === 'results'} change={change}>
                {results.screen.saved ? (
                  <SavedResultBar
                    entry={results.screen.saved}
                    onLookUpAgain={(barcode) => void lookUp(barcode, 'refresh')}
                  />
                ) : null}
                <ResultsScreen
                  analysis={results.screen.analysis}
                  // Read once, as the page opens; going back to it shows it as it was.
                  entrance={playsResultsEntrance(change)}
                  onScanAnother={scanAnother}
                  onOpenIngredient={(ingredientId) =>
                    open({ kind: 'ingredient', analysis: results.screen.analysis, ingredientId })
                  }
                  onRetry={
                    // A result built from confirmed label values (its next_step is null) is not
                    // looked up again: that would throw the confirmed values away.
                    results.screen.analysis.product.barcode && results.screen.analysis.next_step
                      ? () => void lookUp(results.screen.analysis.product.barcode as string)
                      : undefined
                  }
                  onAddLabelPhoto={
                    results.screen.analysis.next_step?.action === 'request_nutrition_photo'
                      ? () => open({ kind: 'photo', barcode: results.screen.analysis.product.barcode })
                      : undefined
                  }
                />
              </ScreenTransition>
            )}

            {view.kind === 'ingredient' && (
              <ScreenTransition key={current.id} active change={change}>
                {ingredient ? (
                  <IngredientDetailScreen entry={ingredient} />
                ) : (
                  <StatusCard
                    kind="error"
                    title="Ingredient not found"
                    message="We couldn't find the details for this ingredient."
                  />
                )}
              </ScreenTransition>
            )}

            <View style={styles.status}>
              {backend.kind === 'loading' && <Text style={styles.statusText}>Checking backend…</Text>}
              {backend.kind === 'ok' && (
                <View style={styles.statusRow}>
                  <View style={[styles.dot, styles.dotOk]} />
                  <Text style={styles.statusText}>
                    Backend connected · {shortCommit(backend.health.commit)}
                  </Text>
                </View>
              )}
              {backend.kind === 'error' && (
                <View style={styles.statusRow}>
                  <View style={[styles.dot, styles.dotError]} />
                  <Text style={styles.statusText}>Backend unreachable ({backend.message})</Text>
                </View>
              )}
              <Text style={styles.statusUrl}>{API_BASE_URL}</Text>
              <Text style={styles.statusUrl}>App build {shortCommit(CLIENT_COMMIT)}</Text>
            </View>
          </View>
        </ViewportProvider>
      </ScrollView>

      {asking ? (
        <ConfirmDialog
          title="Discard your changes?"
          message="The values you edited or confirmed haven't been used yet."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onCancel={() => setLeaving(null)}
          onConfirm={() => {
            setLeaving(null);
            setStack((now) => (top(now).id === leaving.id ? popTo(now, leaving.depth) : now));
          }}
        />
      ) : null}

      <StatusBar style="auto" />
    </View>
  );
}

/** Keeps the bar below the status bar, which the app draws under. */
const BAR_TOP = Platform.select({
  web: 8,
  android: (NativeStatusBar.currentHeight ?? 24) + 4,
  default: 56,
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6f7f6' },
  scroll: { flex: 1 },
  bar: {
    alignItems: 'center',
    paddingTop: BAR_TOP,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e5e2',
    backgroundColor: '#f6f7f6',
  },
  barColumn: { width: '100%', maxWidth: 520 },
  page: {
    flexGrow: 1,
    backgroundColor: '#f6f7f6',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 32,
  },
  pageUnderBar: { paddingTop: 20 },
  column: { width: '100%', maxWidth: 520, gap: 20 },
  columnWide: { maxWidth: 760 },

  header: { gap: 4, alignItems: 'center' },
  title: { fontSize: 28, fontWeight: '700', color: '#1a1a1a' },
  subtitle: { color: '#555', textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e5e2',
    padding: 20,
  },
  status: { alignItems: 'center', gap: 2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: '#1b7f3b' },
  dotError: { backgroundColor: '#b3261e' },
  statusText: { color: '#555', fontSize: 12 },
  statusUrl: { color: '#999', fontSize: 11 },
});
