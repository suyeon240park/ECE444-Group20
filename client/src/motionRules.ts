/**
 * The numbers behind the app's motion and what Reduce Motion changes about them. Nothing from
 * React Native here, so the rules can be tested in Node (tests/motion.test.mjs).
 */
import type { StackChange } from './navigation';

/** In milliseconds. */
export const DURATION = {
  pressIn: 90,
  screen: 220,
  /** The plain fade that replaces movement under Reduce Motion. */
  reducedFade: 120,
  /** The scan line crossing the photo once, one way. */
  sweep: 1100,
  /** The corner brackets closing in on a barcode that was read. */
  snap: 300,
  /** Half a breath of the loading placeholders and the connecting dot. */
  pulse: 900,
  /** The scan card coming in on first launch. */
  rise: 320,
  /** One results card fading and rising in. */
  card: 250,
  /** A %DV bar filling from 0 to its value. */
  bar: 600,
  /** Extra cards or links fading in or out when a section opens or closes. */
  reveal: 180,
} as const;

/** How far the scan card rises on first launch. */
export const HOME_RISE = 12;

/** The lowest opacity of a pulse: gentle, so the placeholders never flash. */
export const PULSE_LOW = 0.55;

export const PRESS_SCALE = 0.97;

/** As far as the page's side padding, so a sliding screen never reaches past the window. */
export const SCREEN_SLIDE = 16;

export type Entrance = {
  /** Where the screen starts; it always ends at opacity 1 and x 0. */
  opacity: number;
  x: number;
  /** 0 when the screen is simply there. */
  duration: number;
};

/** How a screen comes in. Reduce Motion takes the slide away and shortens the fade. */
export function screenEntrance(change: StackChange, reduced: boolean): Entrance {
  if (change === 'none') {
    return { opacity: 1, x: 0, duration: 0 };
  }
  if (reduced || change === 'replace') {
    return { opacity: 0, x: 0, duration: reduced ? DURATION.reducedFade : DURATION.screen };
  }
  return {
    opacity: 0,
    x: change === 'forward' ? SCREEN_SLIDE : -SCREEN_SLIDE,
    duration: DURATION.screen,
  };
}

/** Where the home scan card starts on first launch. Never again after that, e.g. on Back. */
export function homeEntrance(firstLaunch: boolean, reduced: boolean) {
  if (!firstLaunch) {
    return { opacity: 1, y: 0, duration: 0 };
  }
  return reduced
    ? { opacity: 0, y: 0, duration: DURATION.reducedFade }
    : { opacity: 0, y: HOME_RISE, duration: DURATION.rise };
}

/**
 * Where a photo stands: being checked for a barcode, a barcode was read, or the check ended
 * without one. "Found" only means the barcode was read; it says nothing about the food.
 */
export type ScanPhase = 'checking' | 'found' | 'stopped';

export type ScanLook = {
  /** A line moving over the photo. */
  sweep: boolean;
  /** Corner brackets around the photo: none, simply there, or closing in. */
  frame: 'none' | 'static' | 'snap';
  /** The small check that a barcode was read. */
  check: boolean;
};

/** What is drawn over a photo. Under Reduce Motion nothing moves: a still frame instead. */
export function scanLook(phase: ScanPhase, reduced: boolean): ScanLook {
  switch (phase) {
    case 'checking':
      return { sweep: !reduced, frame: reduced ? 'static' : 'none', check: false };
    case 'found':
      return { sweep: false, frame: reduced ? 'static' : 'snap', check: true };
    case 'stopped':
      return { sweep: false, frame: 'none', check: false };
  }
}

/**
 * How long the scan screen stays to show that the barcode was read. The lookup starts at once
 * and an answer that comes sooner cuts it short, so this never delays the result.
 */
export function foundHold(reduced: boolean): number {
  return reduced ? 0 : DURATION.snap;
}

export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };

/** Where an image drawn with resizeMode "contain" sits in its box. The whole box if unknown. */
export function containRect(box: Size, image: Size | null | undefined): Rect {
  if (!image || image.width <= 0 || image.height <= 0 || box.width <= 0 || box.height <= 0) {
    return { x: 0, y: 0, width: Math.max(0, box.width), height: Math.max(0, box.height) };
  }
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/** How far each results card rises as the page opens. */
export const CARD_RISE = 12;
/** The gap between one results card starting and the next. */
export const CARD_STAGGER = 50;
/** Cards further down all start at this delay, so the whole entrance takes about 400 ms. */
export const CARD_STAGGER_MAX = 150;

/**
 * Whether the results cards come in one after another: only when the page opens (a new screen,
 * or one that replaced loading), never when going back to it.
 */
export function playsResultsEntrance(change: StackChange): boolean {
  return change === 'forward' || change === 'replace';
}

export type CardEntrance = { opacity: number; y: number; delay: number; duration: number };

/**
 * Where results card `index` (0 at the top) starts. Under Reduce Motion, or when the page is
 * not opening, it is simply there; the screen's own fade is enough.
 */
export function cardEntrance(index: number, play: boolean, reduced: boolean): CardEntrance {
  if (!play || reduced) {
    return { opacity: 1, y: 0, delay: 0, duration: 0 };
  }
  const delay = Math.min(Math.max(0, index) * CARD_STAGGER, CARD_STAGGER_MAX);
  return { opacity: 0, y: CARD_RISE, delay, duration: DURATION.card };
}

/** Health Canada's reading of %DV, marked on every bar and explained once per list. */
export const DV_TICKS = [
  { percent: 5, label: 'a little' },
  { percent: 15, label: 'a lot' },
] as const;

/** The short key under the explanation: "5% a little · 15% a lot". */
export function dvTickLegend(): string {
  return DV_TICKS.map((tick) => `${tick.percent}% ${tick.label}`).join(' · ');
}

/**
 * How much of a %DV bar is filled, from 0 to 1. The bar stops at 100%; the text beside it keeps
 * the real number, e.g. 177%.
 */
export function dvBarFraction(percent: number | null | undefined): number {
  if (typeof percent !== 'number' || !Number.isFinite(percent) || percent <= 0) {
    return 0;
  }
  return Math.min(percent, 100) / 100;
}

/** Where a bar starts filling from. Under Reduce Motion it is full at once. */
export function barStart(reduced: boolean): number {
  return reduced ? 1 : 0;
}

/** Sources under an explanation: none, a single link shown as it is, or several behind a toggle. */
export function sourcesLayout(count: number): 'none' | 'inline' | 'toggle' {
  if (count <= 0) {
    return 'none';
  }
  return count === 1 ? 'inline' : 'toggle';
}

/** How long opening or closing a section's extra content takes. Instant under Reduce Motion. */
export function revealDuration(reduced: boolean): number {
  return reduced ? 0 : DURATION.reveal;
}
