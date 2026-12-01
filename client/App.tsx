import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  API_BASE_URL,
  CLIENT_COMMIT,
  fetchHealth,
  shortCommit,
  type HealthResponse,
} from './src/api';
import { fetchAnalysis } from './src/analysisApi';
import StatusCard from './src/components/StatusCard';

import { findEntry } from './src/ingredientView';
import { isMockName, MOCKS } from './src/mocks';
import type { AnalysisResult } from './src/productResult';
import BarcodeScreen from './src/screens/BarcodeScreen';
import ConfirmPhotoValuesScreen, {
  type PhotoReading,
} from './src/screens/ConfirmPhotoValuesScreen';
import IngredientDetailScreen from './src/screens/IngredientDetailScreen';
import LabelPhotoScreen from './src/screens/LabelPhotoScreen';

import ResultsScreen from './src/screens/ResultsScreen';

type BackendState =
  | { kind: 'loading' }
  | { kind: 'ok'; health: HealthResponse }
  | { kind: 'error'; message: string };

type Screen =
  | { kind: 'scan' }
  | { kind: 'loading'; barcode: string }
  | { kind: 'error'; barcode: string; code: string; message: string }

  | { kind: 'results'; analysis: AnalysisResult }
  | { kind: 'ingredient'; analysis: AnalysisResult; ingredientId: string }
  // The label-photo path (#63). `back` is the results page to return to, if there was one.
  | { kind: 'photo'; barcode: string | null; back: AnalysisResult | null }
  | { kind: 'confirm'; reading: PhotoReading; barcode: string | null; back: AnalysisResult | null };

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
  const [view, setView] = useState<Screen>(() => {
    const preview = previewFromUrl();
    return preview ? { kind: 'results', analysis: preview } : { kind: 'scan' };
  });
  // Only the latest lookup may change the screen; a slow one for an earlier scan is ignored.
  const latestLookup = useRef(0);

  const scrollRef = useRef<ScrollView>(null);
  // Where the results page was scrolled to when an ingredient's details were opened.
  const scrollY = useRef(0);
  const resultsScrollY = useRef<number | null>(null);


  async function openResults(barcode: string) {
    const lookup = ++latestLookup.current;
    setView({ kind: 'loading', barcode });
    const outcome = await fetchAnalysis(barcode);
    if (latestLookup.current !== lookup) {
      return;
    }
    setView(
      outcome.kind === 'ok'
        ? { kind: 'results', analysis: outcome.analysis }
        : { kind: 'error', barcode, code: outcome.code, message: outcome.message },
    );
  }

  function scanAnother() {
    latestLookup.current += 1;

    resultsScrollY.current = null;
    setView({ kind: 'scan' });
  }

  function openIngredient(analysis: AnalysisResult, ingredientId: string) {
    resultsScrollY.current = scrollY.current;
    setView({ kind: 'ingredient', analysis, ingredientId });
  }

  function closeIngredient(analysis: AnalysisResult) {
    setView({ kind: 'results', analysis });
  }

  /** With a barcode, the label fills that product's gaps; without one, the result is nutrition-only. */
  function openLabelPhoto(barcode: string | null, back: AnalysisResult | null) {
    latestLookup.current += 1;
    setView({ kind: 'photo', barcode, back });
  }

  function leaveLabelPhoto(back: AnalysisResult | null) {
    if (back) {
      setView({ kind: 'results', analysis: back });
    } else {
      scanAnother();
    }
  }

  // Every screen opens at the top, except the results page on the way back from an
  // ingredient's details, which returns to where it was.
  useEffect(() => {
    if (view.kind === 'results' && resultsScrollY.current !== null) {
      const y = resultsScrollY.current;
      resultsScrollY.current = null;
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ y, animated: false }));
    } else {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [view.kind]);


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

  const resultsView = view.kind === 'results' || view.kind === 'ingredient' ? view : null;
  const ingredient =
    view.kind === 'ingredient'
      ? findEntry(view.analysis.ingredients, view.ingredientId)
      : undefined;

  return (

    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
    >
      <View style={[styles.column, resultsView && styles.columnWide]}>

        <View style={styles.header}>
          <Text style={styles.title}>What's in My Food?</Text>
          {view.kind === 'scan' ? (
            <Text style={styles.subtitle}>
              Scan a packaged food's barcode to see its nutrition and ingredients, explained in
              plain language.
            </Text>
          ) : null}
        </View>

        {view.kind === 'scan' && backend.kind === 'loading' && (
          <StatusCard
            kind="loading"
            message="Connecting to the server…"
            slowMessage="Waking the server up. After a quiet period this takes up to a minute; you can scan as soon as it's ready."
          />
        )}

        {view.kind === 'scan' && backend.kind === 'error' && (
          <StatusCard
            kind="error"
            title="Can't reach the server"
            message="Check your internet connection, then try again."
            actions={[{ label: 'Try again', onPress: checkBackend, primary: true }]}
          />
        )}

        {view.kind === 'scan' && (
          <View style={styles.card}>
            <BarcodeScreen
              ready={backend.kind === 'ok'}
              onBarcode={(barcode) => void openResults(barcode)}
              onPhotoInstead={() => openLabelPhoto(null, null)}
            />
          </View>
        )}

        {view.kind === 'loading' && (
          <View style={styles.card}>

            <StatusCard
              kind="loading"
              message={`Looking up barcode ${view.barcode}…`}
              slowMessage="Still looking. The food database is slow to answer; this can take up to 20 seconds."
            />

          </View>
        )}

        {view.kind === 'error' && (
          <StatusCard
            kind="error"
            title="Couldn't get the product"
            message={view.message}
            actions={[
              ...(PHOTO_INSTEAD.includes(view.code)
                ? [
                    {
                      label: 'Photograph the Nutrition Facts',
                      // No barcode is sent: with no product on screen, the photo gives the
                      // nutrition-only result this screen offers.
                      onPress: () => openLabelPhoto(null, null),
                      primary: true,
                    },
                  ]
                : []),
              {
                label: 'Try again',
                onPress: () => void openResults(view.barcode),
                primary: !PHOTO_INSTEAD.includes(view.code),
              },
              { label: 'Scan another product', onPress: scanAnother },
            ]}
          />
        )}

        {view.kind === 'photo' && (
          <View style={styles.card}>
            <LabelPhotoScreen
              barcode={view.barcode}
              onReading={(reading) =>
                setView({ kind: 'confirm', reading, barcode: view.barcode, back: view.back })
              }
              onCancel={() => leaveLabelPhoto(view.back)}
              cancelLabel={view.back ? 'Back to results' : 'Scan another product'}
            />
          </View>
        )}

        {view.kind === 'confirm' && (
          <View style={styles.card}>
            <ConfirmPhotoValuesScreen
              reading={view.reading}
              onAnalyzed={(analysis) => setView({ kind: 'results', analysis })}
              onRetake={() => openLabelPhoto(view.barcode, view.back)}
              onCancel={() => leaveLabelPhoto(view.back)}
              cancelLabel={view.back ? 'Back to results' : 'Scan another product'}
            />
          </View>
        )}


        {/* The results page stays mounted (hidden) while an ingredient is open, so its
            "Show N more" state is still there on the way back. */}
        {resultsView && (
          <View style={view.kind === 'ingredient' ? styles.hidden : undefined}>
            <ResultsScreen
              analysis={resultsView.analysis}
              onScanAnother={scanAnother}
              onOpenIngredient={(id) => openIngredient(resultsView.analysis, id)}

              onRetry={
                // A result built from confirmed label values (its next_step is null) is not
                // looked up again: that would throw the confirmed values away.
                resultsView.analysis.product.barcode && resultsView.analysis.next_step
                  ? () => void openResults(resultsView.analysis.product.barcode as string)
                  : undefined
              }
              onAddLabelPhoto={
                resultsView.analysis.next_step?.action === 'request_nutrition_photo'
                  ? () =>
                      openLabelPhoto(resultsView.analysis.product.barcode, resultsView.analysis)
                  : undefined
              }

            />
          </View>
        )}

        {view.kind === 'ingredient' &&
          (ingredient ? (
            <IngredientDetailScreen
              entry={ingredient}
              onBack={() => closeIngredient(view.analysis)}
            />
          ) : (
            <StatusCard
              kind="error"
              title="Ingredient not found"
              message="We couldn't find the details for this ingredient."
              actions={[
                {
                  label: 'Back to results',
                  onPress: () => closeIngredient(view.analysis),
                  primary: true,
                },
              ]}
            />
          ))}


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

      <StatusBar style="auto" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    backgroundColor: '#f6f7f6',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 32,
  },
  column: { width: '100%', maxWidth: 520, gap: 20 },
  columnWide: { maxWidth: 760 },

  hidden: { display: 'none' },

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
