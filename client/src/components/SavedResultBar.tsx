import { useState } from 'react';

import { formatLocalDate } from '../format';
import type { HistoryEntry } from '../history';
import StatusCard from './StatusCard';

type Props = {
  entry: HistoryEntry;
  onLookUpAgain: (barcode: string) => void;
};

/** Says that the result below is a saved one and from when, and offers a fresh lookup. */
export default function SavedResultBar({ entry, onLookUpAgain }: Props) {
  const [warning, setWarning] = useState(false);
  const { barcode } = entry;

  if (warning && barcode) {
    return (
      <StatusCard
        kind="notice"
        title="Replace the values you confirmed?"
        message="This result includes values you confirmed from a Nutrition Facts photo. Looking it up again replaces them with what the food database has now."
        actions={[
          { label: 'Keep my values', onPress: () => setWarning(false), primary: true },
          { label: 'Look up and replace', onPress: () => onLookUpAgain(barcode) },
        ]}
      />
    );
  }
  return (
    <StatusCard
      kind="notice"
      title={`Saved result from ${formatLocalDate(entry.savedAt)}`}
      message={
        barcode
          ? 'This is what the app showed then. The product may have changed since.'
          : 'This is what the app showed then. It has no barcode, so it cannot be looked up again.'
      }
      actions={
        barcode
          ? [
              {
                label: 'Look up again',
                onPress: () =>
                  entry.confirmedFromPhoto ? setWarning(true) : onLookUpAgain(barcode),
              },
            ]
          : []
      }
    />
  );
}
