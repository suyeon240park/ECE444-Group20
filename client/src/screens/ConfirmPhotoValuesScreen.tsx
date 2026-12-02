import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  confirmPhotoValues,
  type AnalysisResult,
  type ConfirmationRequest,
  type ConfirmOutcome,
  type ProductResult,
} from '../analysis';
import PressableScale from '../components/PressableScale';
import { selectionHaptic, tapHaptic } from '../haptics';
import { CHECK_SPRING, EASING, USE_NATIVE_DRIVER, useReducedMotion } from '../motion';
import { checkPop, confirmAllDelays, DURATION, tintDuration } from '../motionRules';
import {
  buildConfirmationRequest,
  buildFields,
  canConfirm,
  fieldError,
  SERVING_PATH,
  type Field,
} from '../photoConfirmation';

/** What `POST /api/analysis/label-photo` gave: a result, or 422 `nutrition_table_not_found`. */
export type PhotoReading = { status: 'not_found' } | { status: 'found'; result: ProductResult };

type Props = {
  reading: PhotoReading;
  /** Called with the re-analyzed result once the confirmed values are sent. */
  onAnalyzed: (analysis: AnalysisResult) => void;
  onRetake: () => void;
  /** Called when the person edits or confirms a value, so leaving can ask first. */
  onTouched?: () => void;
  /** Leave for the scanner without using the photo. */
  onScanAnother?: () => void;
  /** Sends the confirmed values; replaced in previews and tests. */
  submit?: (request: ConfirmationRequest) => Promise<ConfirmOutcome>;
};

export const NO_TABLE_MESSAGE =
  "We couldn't find a Nutrition Facts table in this photo. Try a clearer photo of the table.";

/**
 * Shows each value read from a Nutrition Facts photo and lets the user confirm or correct
 * it before it is used (#39, Q1). Values the user does not confirm are not used for
 * explanations (#37) or whole-package totals (#36).
 */
export default function ConfirmPhotoValuesScreen({
  reading,
  onAnalyzed,
  onRetake,
  onTouched,
  onScanAnother,
  submit = confirmPhotoValues,
}: Props) {
  const leave = onScanAnother ? (
    <PressableScale
      accessibilityRole="button"
      style={[styles.button, styles.buttonSecondary]}
      onPress={onScanAnother}
    >
      <Text style={styles.buttonSecondaryText}>Scan another product</Text>
    </PressableScale>
  ) : null;

  if (reading.status === 'not_found') {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>No Nutrition Facts table found</Text>
        <Text style={styles.help}>{NO_TABLE_MESSAGE}</Text>
        <PressableScale style={[styles.button, styles.buttonPrimary]} onPress={onRetake}>
          <Text style={styles.buttonPrimaryText}>Retake photo</Text>
        </PressableScale>
        {leave}
      </View>
    );
  }
  return (
    <ConfirmForm
      result={reading.result}
      onAnalyzed={onAnalyzed}
      onRetake={onRetake}
      onTouched={onTouched}
      submit={submit}
      leave={leave}
    />
  );
}

function ConfirmForm({
  result,
  onAnalyzed,
  onRetake,
  onTouched,
  submit,
  leave,
}: {
  result: ProductResult;
  onAnalyzed: (analysis: AnalysisResult) => void;
  onRetake: () => void;
  onTouched?: () => void;
  submit: (request: ConfirmationRequest) => Promise<ConfirmOutcome>;
  /** The button that leaves without using the photo, when the screen was given one. */
  leave: ReactNode;
}) {
  const [fields, setFields] = useState<Field[]>(() => buildFields(result));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setSending(true);
    setError(null);
    const outcome = await submit(buildConfirmationRequest(result, fields));
    setSending(false);
    if (outcome.kind === 'ok') {
      onAnalyzed(outcome.analysis);
    } else {
      setError(outcome.message);
    }
  };

  // After "Confirm all", how long each newly confirmed check waits before it pops in.
  const [popDelays, setPopDelays] = useState<Record<string, number>>({});

  const update = (path: string, change: Partial<Field>) => {
    onTouched?.();
    // A single change pops at once.
    setPopDelays((now) => (Object.keys(now).length > 0 ? {} : now));
    setFields((current) =>
      current.map((field) =>
        field.path === path
          ? // Any edit needs a fresh confirmation, so a changed value is never pre-confirmed.
            { ...field, ...change, confirmed: change.confirmed ?? false }
          : field,
      ),
    );
  };

  const confirmable = fields.filter(canConfirm);
  const allConfirmed = confirmable.length > 0 && confirmable.every((f) => f.confirmed);
  const highlighted = fields.filter((f) => f.highlighted);
  const nutrients = fields.filter((f) => !f.highlighted);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Check the values from your photo</Text>
      <Text style={styles.help}>
        These were read from the photo automatically and may contain mistakes. Compare each one with
        the label, fix anything that is wrong, and confirm it. Values you don't confirm are not
        used.
      </Text>

      {highlighted.length > 0 ? (
        <View style={styles.highlightBox}>
          <Text style={styles.highlightTitle}>Check these first</Text>
          <Text style={styles.help}>
            The serving size and servings per package change every total.
          </Text>
          {highlighted.map((field) => (
            <FieldRow
              key={field.path}
              field={field}
              update={update}
              popDelay={popDelays[field.path]}
            />
          ))}
        </View>
      ) : null}

      {nutrients.map((field) => (
        <FieldRow key={field.path} field={field} update={update} popDelay={popDelays[field.path]} />
      ))}

      <PressableScale
        style={[styles.button, styles.buttonSecondary]}
        onPress={() => {
          selectionHaptic();
          onTouched?.();
          // In the order shown, so the checks pop in from the top down.
          setPopDelays(
            confirmAllDelays(
              [...highlighted, ...nutrients].map((f) => ({
                path: f.path,
                before: f.confirmed,
                after: canConfirm(f),
              })),
            ),
          );
          setFields((current) => current.map((f) => ({ ...f, confirmed: canConfirm(f) })));
        }}
      >
        <Text style={styles.buttonSecondaryText}>
          {allConfirmed ? 'All values confirmed' : 'Confirm all values I checked'}
        </Text>
      </PressableScale>
      <View style={styles.buttons}>
        <PressableScale
          style={[styles.button, styles.buttonSecondary, styles.flex]}
          onPress={onRetake}
        >
          <Text style={styles.buttonSecondaryText}>Retake photo</Text>
        </PressableScale>
        <PressableScale
          style={[styles.button, styles.buttonPrimary, styles.flex, sending && styles.dim]}
          disabled={sending}
          onPress={() => {
            tapHaptic();
            void send();
          }}
        >
          {sending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonPrimaryText}>Use these values</Text>
          )}
        </PressableScale>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {leave}
    </View>
  );
}

function FieldRow({
  field,
  update,
  popDelay = 0,
}: {
  field: Field;
  update: (path: string, change: Partial<Field>) => void;
  /** How long a newly confirmed check waits before it pops in, after "Confirm all". */
  popDelay?: number;
}) {
  const error = fieldError(field);
  const confirmable = canConfirm(field);
  const reduced = useReducedMotion();
  // 0 for a plain row, 1 for the confirmed green.
  const [tint] = useState(() => new Animated.Value(field.confirmed ? 1 : 0));
  const [checkScale] = useState(() => new Animated.Value(1));
  const [checkOpacity] = useState(() => new Animated.Value(1));
  const first = useRef(true);

  // The state changes at once; only the look follows. Turning it off goes back quietly.
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const target = field.confirmed ? 1 : 0;
    const duration = tintDuration(reduced);
    const from = checkPop(popDelay, reduced);
    tint.stopAnimation();
    checkScale.stopAnimation();
    checkOpacity.stopAnimation();
    if (!field.confirmed || !from.animate) {
      checkScale.setValue(1);
      checkOpacity.setValue(1);
    }
    if (duration === 0) {
      tint.setValue(target);
      return;
    }
    const delay = field.confirmed ? from.delay : 0;
    const animations = [
      Animated.timing(tint, {
        toValue: target,
        duration,
        delay,
        easing: EASING.enter,
        // Colours run on the JavaScript side.
        useNativeDriver: false,
        isInteraction: false,
      }),
    ];
    if (field.confirmed && from.animate) {
      checkScale.setValue(from.scale);
      checkOpacity.setValue(from.opacity);
      const settings = { useNativeDriver: USE_NATIVE_DRIVER, isInteraction: false, delay };
      animations.push(
        Animated.spring(checkScale, { toValue: 1, ...CHECK_SPRING, ...settings }),
        Animated.timing(checkOpacity, { toValue: 1, duration: DURATION.pressIn, ...settings }),
      );
    }
    animations.forEach((animation) => animation.start());
    return () => animations.forEach((animation) => animation.stop());
  }, [field.confirmed]);

  // Reduce Motion turned on halfway: everything where it ends, at once.
  useEffect(() => {
    if (reduced) {
      tint.stopAnimation();
      checkScale.stopAnimation();
      checkOpacity.stopAnimation();
      tint.setValue(field.confirmed ? 1 : 0);
      checkScale.setValue(1);
      checkOpacity.setValue(1);
    }
  }, [reduced]);

  const rowColours = {
    backgroundColor: tint.interpolate({
      inputRange: [0, 1],
      outputRange: [COLOURS.row, COLOURS.rowConfirmed],
    }),
    borderColor: tint.interpolate({
      inputRange: [0, 1],
      outputRange: [COLOURS.rowBorder, COLOURS.rowBorderConfirmed],
    }),
  };

  return (
    <Animated.View style={[styles.row, rowColours]}>
      <View style={styles.rowHeader}>
        <Text style={styles.label}>{field.label}</Text>
        <PressableScale
          accessibilityRole="checkbox"
          accessibilityState={{
            checked: field.confirmed,
            disabled: !confirmable,
          }}
          // react-native-web ignores accessibilityState; these say the same on the web.
          aria-checked={field.confirmed}
          aria-disabled={!confirmable}
          disabled={!confirmable}
          onPress={() => {
            selectionHaptic();
            update(field.path, { confirmed: !field.confirmed });
          }}
          style={[styles.check, field.confirmed && styles.checkOn, !confirmable && styles.dim]}
        >
          {field.confirmed ? (
            <>
              <Animated.View
                style={{ opacity: checkOpacity, transform: [{ scale: checkScale }] }}
                // The words say it; the mark is only for the eye.
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                aria-hidden
              >
                <Text style={styles.checkTextOn}>✓</Text>
              </Animated.View>
              <Text style={styles.checkTextOn}>Confirmed by you</Text>
            </>
          ) : (
            <Text style={styles.checkText}>Confirm</Text>
          )}
        </PressableScale>
      </View>
      {field.unread ? (
        <Text style={styles.warning}>
          Not read from the photo. Enter it from the label, or leave it blank.
        </Text>
      ) : null}
      <View style={styles.inputs}>
        <TextInput
          style={styles.input}
          value={field.amountText}
          onChangeText={(text) =>
            // A corrected amount makes a %DV read from the same line suspect: clear it, so
            // the user enters the printed one or it is calculated from the new amount.
            update(
              field.path,
              field.dvText === null ? { amountText: text } : { amountText: text, dvText: '' },
            )
          }
          keyboardType="decimal-pad"
          placeholder="Not read"
          accessibilityLabel={`${field.label} amount`}
        />
        {field.path === SERVING_PATH ? (
          <View style={styles.units}>
            {(['g', 'ml'] as const).map((unit) => (
              <PressableScale
                key={unit}
                onPress={() => update(field.path, { unit })}
                style={[styles.unit, field.unit === unit && styles.unitOn]}
              >
                <Text style={field.unit === unit ? styles.checkTextOn : styles.checkText}>
                  {unit === 'ml' ? 'mL' : unit}
                </Text>
              </PressableScale>
            ))}
          </View>
        ) : field.unit ? (
          <Text style={styles.unitText}>{field.unit}</Text>
        ) : null}
        {field.dvText !== null ? (
          <>
            <TextInput
              style={[styles.input, styles.dvInput]}
              value={field.dvText}
              onChangeText={(text) => update(field.path, { dvText: text })}
              keyboardType="decimal-pad"
              placeholder="auto"
              accessibilityLabel={`${field.label} percent daily value`}
            />
            <Text style={styles.unitText}>% DV</Text>
          </>
        ) : null}
      </View>
      {field.dvText === '' && field.amountText.trim() !== '' ? (
        <Text style={styles.hint}>
          Enter the %DV printed on the label, or leave it empty to have it calculated.
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Animated.View>
  );
}

/** A value's row, plain and confirmed; the tint moves between them. */
const COLOURS = {
  row: '#ffffff',
  rowConfirmed: '#f1faf3',
  rowBorder: '#e2e5e2',
  rowBorderConfirmed: '#1b7f3b',
};

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', gap: 12 },
  heading: { fontSize: 18, fontWeight: '600', color: '#1a1a1a' },
  help: { color: '#555', lineHeight: 20 },
  highlightBox: {
    gap: 8,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0b252',
    backgroundColor: '#fff6e5',
  },
  highlightTitle: { fontWeight: '600', color: '#7a4b00' },
  row: {
    gap: 6,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  label: { fontWeight: '600', color: '#1a1a1a', flexShrink: 1 },
  inputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  input: {
    minWidth: 90,
    borderWidth: 1,
    borderColor: '#c9cfc9',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    fontSize: 16,
    color: '#1a1a1a',
    backgroundColor: '#fff',
  },
  dvInput: { minWidth: 60 },
  unitText: { color: '#555' },
  units: { flexDirection: 'row', gap: 6 },
  unit: {
    borderWidth: 1,
    borderColor: '#1b7f3b',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  unitOn: { backgroundColor: '#1b7f3b' },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#1b7f3b',
    borderRadius: 16,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  checkOn: { backgroundColor: '#1b7f3b' },
  checkText: { color: '#1b7f3b', fontWeight: '600' },
  checkTextOn: { color: '#fff', fontWeight: '600' },
  dim: { opacity: 0.4 },
  warning: { color: '#7a4b00' },
  hint: { color: '#555', fontSize: 12 },
  error: { color: '#b3261e' },
  buttons: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  buttonPrimary: { backgroundColor: '#1b7f3b', borderColor: '#1b7f3b' },
  buttonSecondary: { backgroundColor: '#fff', borderColor: '#1b7f3b' },
  buttonPrimaryText: { color: '#fff', fontWeight: '600' },
  buttonSecondaryText: { color: '#1b7f3b', fontWeight: '600' },
});
