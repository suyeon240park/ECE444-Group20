import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { detectBarcode, type PickedImage } from '../barcode';
import {
  failure,
  formatLabel,
  validateImage,
  type BarcodeErrorCode,
  type BarcodeResult,
} from '../barcodeRules';
import PressableScale from '../components/PressableScale';
import { ScanPreview } from '../components/ScanOverlay';
import StatusCard from '../components/StatusCard';
import { tapHaptic } from '../haptics';
import LiveScanner, { isLiveScanSupported } from '../LiveScanner';
import type { LiveScanOutcome } from '../liveScan';
import { useReducedMotion } from '../motion';
import { foundHold, type ScanPhase } from '../motionRules';

type Source = 'camera' | 'library';

/** Failures to do with sending the photo or the server's answer, not with the photo itself. */
const CONNECTION_CODES: readonly BarcodeErrorCode[] = [
  'network_error',
  'timeout',
  'upload_failed',
  'unexpected_response',
];

type ScreenState =
  | { kind: 'idle' }
  | { kind: 'live'; request: number }
  | { kind: 'loading'; previewUri: string }
  | { kind: 'success'; previewUri: string; barcode: string; format: string }
  | { kind: 'failure'; previewUri: string | null; code: BarcodeErrorCode; message: string };

/** Picker settings for product photos; the label photo (#63) uses them too. */
export const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Compresses the photo before it is uploaded.
  quality: 0.8,
  allowsEditing: false,
  exif: false,
  // iOS keeps library photos as HEIC unless it is asked for the compatible (JPEG) version.
  // Ignored on Android and the web. The HEIC check in validateImage stays as a fallback.
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

function toState(previewUri: string | null, outcome: BarcodeResult): ScreenState {
  if (outcome.ok) {
    return {
      kind: 'success',
      previewUri: previewUri ?? '',
      barcode: outcome.barcode,
      format: outcome.format,
    };
  }
  return { kind: 'failure', previewUri, code: outcome.code, message: outcome.message };
}

/** What is drawn over the photo in each state. */
const PHASES: Record<ScreenState['kind'], ScanPhase | null> = {
  idle: null,
  live: null,
  loading: 'checking',
  success: 'found',
  failure: 'stopped',
};

/** Failures that mean the photo or the camera showed no readable barcode. */
const NO_BARCODE_CODES: readonly BarcodeErrorCode[] = ['no_barcode_found', 'live_timeout'];

/**
 * Real products with complete Open Food Facts records, for someone with no packaged food
 * at hand (#87). Each opens the same lookup as a scanned barcode.
 */
const SAMPLES: readonly { label: string; barcode: string }[] = [
  { label: 'Tomato ketchup', barcode: '0013000006408' },
  { label: 'Multi-grain cereal', barcode: '065633132832' },
  { label: 'Tomato soup', barcode: '063211000115' },
];

type Props = {
  /**
   * Called once with the barcode when one is read; the results page opens from it (#41).
   * `holdMs`: how long this screen may stay to show the barcode was read (0 for a sample).
   */
  onBarcode?: (barcode: string, holdMs?: number) => void;
  /** Opens the Nutrition Facts photo path, offered when no barcode can be read (F1, #87). */
  onPhotoInstead?: () => void;
  /** False while the server is still waking or cannot be reached; scanning waits for it. */
  ready?: boolean;
  /** Opens the past scans. Offered even while the server is waking: they need no server. */
  onPastScans?: () => void;
};

/**
 * Take or upload a photo of a product, send it to the backend, show the barcode found.
 * On the web, a webcam mode keeps scanning until it reads one.
 */
export default function BarcodeScreen({
  onBarcode,
  onPhotoInstead,
  ready = true,
  onPastScans,
}: Props) {
  const [state, setState] = useState<ScreenState>({ kind: 'idle' });
  // Only the latest request may update the screen; older ones, and ones that finish
  // after the screen is gone, are ignored.
  const latestRequest = useRef(0);
  // What "Try again" repeats after a failure: the last way the person started a scan.
  const lastStart = useRef<Source | 'live'>('library');
  const reduced = useReducedMotion();

  useEffect(() => {
    return () => {
      latestRequest.current += 1;
    };
  }, []);

  useEffect(() => {
    if (state.kind === 'success') {
      // The brackets close in on the photo while the lookup is already on its way.
      onBarcode?.(state.barcode, state.previewUri ? foundHold(reduced) : 0);
    }
    // Only a new result should fire it, not a new callback from a parent re-render.
  }, [state]);

  const busy = state.kind === 'loading' || state.kind === 'live';
  // The barcode was read and the lookup is opening: further presses are ignored.
  const found = state.kind === 'success';
  const waiting = busy || !ready;
  const liveSupported = isLiveScanSupported();

  function startLive() {
    if (found) {
      return;
    }
    tapHaptic();
    lastStart.current = 'live';
    setState({ kind: 'live', request: ++latestRequest.current });
  }

  function stopLive() {
    latestRequest.current += 1;
    setState({ kind: 'idle' });
  }

  function onLiveResult(request: number, outcome: LiveScanOutcome) {
    if (latestRequest.current !== request) {
      return;
    }
    const previewUri = outcome.image?.file ? URL.createObjectURL(outcome.image.file) : null;
    setState(toState(previewUri, outcome.result));
  }

  function tryAgain() {
    if (lastStart.current === 'live') {
      startLive();
    } else {
      void pick(lastStart.current);
    }
  }

  async function pick(source: Source) {
    if (found) {
      return;
    }
    tapHaptic();
    lastStart.current = source;
    const request = ++latestRequest.current;
    const showFailure = (code: BarcodeErrorCode, previewUri: string | null = null) => {
      if (latestRequest.current === request) {
        setState(toState(previewUri, failure(code)));
      }
    };

    let picked: ImagePicker.ImagePickerResult;
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          showFailure('camera_permission_denied');
          return;
        }
        picked = await ImagePicker.launchCameraAsync(PICKER_OPTIONS);
      } else {
        picked = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
      }
    } catch {
      showFailure('picker_error');
      return;
    }
    if (picked.canceled || latestRequest.current !== request) {
      return;
    }

    const asset = picked.assets[0];
    const image: PickedImage = {
      uri: asset.uri,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
      file: asset.file,
    };

    const invalid = validateImage(image);
    if (invalid) {
      showFailure(invalid, image.uri);
      return;
    }

    setState({ kind: 'loading', previewUri: image.uri });
    const outcome = await detectBarcode(image);
    if (latestRequest.current === request) {
      setState(toState(image.uri, outcome));
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Scan a product</Text>
      <Text style={styles.help}>
        Upload or take a photo of the barcode on the package. Keep the barcode flat, in focus and
        fully in frame. The app will look up the product for you.
      </Text>

      <View style={styles.buttons}>
        <ActionButton
          label="Upload photo"
          onPress={() => pick('library')}
          disabled={waiting}
          primary
        />
        {liveSupported ? (
          <ActionButton label="Scan live" onPress={startLive} disabled={waiting} />
        ) : (
          // Phones in Expo Go, and web pages that cannot open a webcam, take one photo instead.
          <ActionButton label="Take photo" onPress={() => pick('camera')} disabled={waiting} />
        )}
      </View>

      {onPastScans ? (
        <View style={styles.buttons}>
          <ActionButton label="Past scans" onPress={onPastScans} disabled={false} />
        </View>
      ) : null}

      {onBarcode && !busy ? (
        <View style={styles.samples}>
          <Text style={styles.samplesLabel}>No product nearby? Try a sample:</Text>
          <View style={styles.sampleRow}>
            {SAMPLES.map((sample) => (
              <PressableScale
                key={sample.barcode}
                accessibilityRole="button"
                accessibilityLabel={`Try the sample product: ${sample.label}`}
                accessibilityState={{ disabled: !ready }}
                onPress={() => {
                  if (found) {
                    return;
                  }
                  tapHaptic();
                  onBarcode(sample.barcode);
                }}
                disabled={!ready}
                style={[styles.sample, !ready && styles.buttonDim]}
              >
                <Text style={styles.sampleText}>{sample.label}</Text>
              </PressableScale>
            ))}
          </View>
        </View>
      ) : null}

      {state.kind === 'live' && (
        <LiveScanner onResult={(outcome) => onLiveResult(state.request, outcome)} onStop={stopLive} />
      )}

      {'previewUri' in state && state.previewUri ? (
        <ScanPreview uri={state.previewUri} phase={PHASES[state.kind]} />
      ) : null}

      {state.kind === 'loading' && <StatusCard kind="loading" message="Looking for a barcode…" />}

      {state.kind === 'success' && (
        <StatusCard
          kind="success"
          title="Barcode found"
          message={`${state.barcode}${state.format ? ` (${formatLabel(state.format)})` : ''}`}
        />
      )}

      {state.kind === 'failure' && (
        <StatusCard
          kind="error"
          title={
            CONNECTION_CODES.includes(state.code)
              ? "Couldn't check the photo"
              : "Couldn't read a barcode"
          }
          message={state.message}
          actions={[
            { label: 'Try again', onPress: tryAgain, primary: true },
            // F1: when no barcode is detected, offer to read the Nutrition Facts table instead.
            ...(onPhotoInstead && NO_BARCODE_CODES.includes(state.code)
              ? [{ label: 'Photograph the Nutrition Facts', onPress: onPhotoInstead }]
              : []),
          ]}
        />
      )}
    </View>
  );
}

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  disabled: boolean;
  primary?: boolean;
};

export function ActionButton({ label, onPress, disabled, primary }: ActionButtonProps) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        disabled && styles.buttonDim,
      ]}
    >
      <Text style={primary ? styles.buttonPrimaryText : styles.buttonSecondaryText}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 16 },
  heading: { fontSize: 18, fontWeight: '600', color: '#1a1a1a' },
  help: { color: '#555', lineHeight: 20 },
  buttons: { flexDirection: 'row', gap: 12 },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  buttonPrimary: { backgroundColor: '#1b7f3b', borderColor: '#1b7f3b' },
  buttonSecondary: { backgroundColor: '#fff', borderColor: '#1b7f3b' },
  buttonDim: { opacity: 0.6 },
  buttonPrimaryText: { color: '#fff', fontWeight: '600' },
  buttonSecondaryText: { color: '#1b7f3b', fontWeight: '600' },
  samples: { gap: 8 },
  samplesLabel: { color: '#555', fontSize: 13 },
  sampleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sample: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#c9d6cc',
    backgroundColor: '#f1faf3',
  },
  sampleText: { color: '#1b7f3b', fontSize: 13, fontWeight: '600' },
});
