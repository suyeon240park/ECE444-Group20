/**
 * Which screens are open, as a stack: the last entry is the one on screen and Back removes it.
 * Pure functions, so the rules can be tested without React (tests/navigation.test.mjs).
 */
import type { AnalysisResult } from './productResult';
import type { PhotoReading } from './screens/ConfirmPhotoValuesScreen';

export type Screen =
  | { kind: 'scan' }
  | { kind: 'loading'; barcode: string }
  | { kind: 'error'; barcode: string; code: string; message: string }
  | { kind: 'results'; analysis: AnalysisResult }
  | { kind: 'ingredient'; analysis: AnalysisResult; ingredientId: string }
  // The label-photo path (#63). Back returns to whichever screen opened it.
  | { kind: 'photo'; barcode: string | null }
  | { kind: 'confirm'; reading: PhotoReading; barcode: string | null };

export type Entry = {
  /** Identifies this visit, so a slow answer for a screen that was left can be ignored. */
  id: number;
  screen: Screen;
  /** Where the page was scrolled to when another screen was opened on top of it. */
  scrollY: number;
};

export type ResultsEntry = Entry & { screen: { kind: 'results' } };

/** Never empty: the first entry is home. */
export type Stack = readonly Entry[];

/** Screens a product is opened from. Everything above them belongs to that product. */
const BASE_KINDS: readonly Screen['kind'][] = ['scan'];

let lastId = 0;

export function entry(screen: Screen): Entry {
  lastId += 1;
  return { id: lastId, screen, scrollY: 0 };
}

export function top(stack: Stack): Entry {
  return stack[stack.length - 1];
}

/** Open `next` over the screen `fromId`. Ignored if that screen is no longer on top. */
export function push(stack: Stack, fromId: number, next: Entry, scrollY = 0): Stack {
  const current = top(stack);
  return current.id === fromId ? [...stack.slice(0, -1), { ...current, scrollY }, next] : stack;
}

/** Swap the screen `fromId` for `next`. Ignored if that screen is no longer on top. */
export function replace(stack: Stack, fromId: number, next: Entry): Stack {
  return top(stack).id === fromId ? [...stack.slice(0, -1), next] : stack;
}

/**
 * Show a finished analysis over the screen the product was opened from, dropping the steps that
 * led to it (loading, error, photo, confirm, older results), so Back never lands on one of them.
 * Ignored if `fromId`, the step that finished, is no longer on top.
 */
export function showResults(stack: Stack, fromId: number, analysis: AnalysisResult): Stack {
  if (top(stack).id !== fromId) {
    return stack;
  }
  let base = stack.length;
  while (base > 1 && !BASE_KINDS.includes(stack[base - 1].screen.kind)) {
    base -= 1;
  }
  return [...stack.slice(0, base), entry({ kind: 'results', analysis })];
}

/** Go back until `depth` screens are open. Home always stays. */
export function popTo(stack: Stack, depth: number): Stack {
  const kept = Math.max(1, depth);
  return kept < stack.length ? stack.slice(0, kept) : stack;
}

/** The results page on or under the top, if there is one. */
export function openResults(stack: Stack): ResultsEntry | null {
  const found = [...stack].reverse().find((item) => item.screen.kind === 'results');
  return (found as ResultsEntry | undefined) ?? null;
}
