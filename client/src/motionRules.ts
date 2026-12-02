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
  /** A past scan fading and sliding away after Remove. */
  rowFade: 110,
  /** The rows below it then closing the gap; with rowFade about 250 ms in all. */
  rowCollapse: 140,
  /** Every past scan fading out together after "Clear all". */
  clearFade: 180,
  /** A confirmed value's row tinting to the confirmed green, or back. */
  tint: 200,
  /** The confirm question's card settling in. */
  dialog: 180,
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

/** Said once, above the first bar. */
export const DV_BAR_INTRO =
  "Each bar shows how much of a full day's value one serving gives. " +
  'Health Canada: 5% or less is a little, 15% or more is a lot.';

/**
 * The line right above a bar: "22% of a day's value · a lot". The words after the dot are the
 * server's interpretation, never the app's own; between 5% and 15% there are none.
 */
export function dvMeaning(displayPercent: number, interpretationText: string | null): string {
  const amount = `${displayPercent}% of a day's value`;
  return interpretationText ? `${amount} · ${interpretationText}` : amount;
}

/** True when the value is past the end of the bar, so the bar shows it is cut off. */
export function dvBarCapped(percent: number | null | undefined): boolean {
  return typeof percent === 'number' && Number.isFinite(percent) && percent > 100;
}

/** The end marker on a cut-off bar: "177% ▸". */
export function dvCapLabel(percent: number): string {
  return `${percent}% ▸`;
}

/** The numbers under a bar: both ends and the two marks. */
export const DV_SCALE_LABELS = [
  { text: '0', at: 0 },
  { text: '5%', at: 5 },
  { text: '15%', at: 15 },
  { text: '100%', at: 100 },
] as const;

export type ScaleLabelPlace = { text: string; left: number; width: number };

/** Space kept between two numbers under a bar, in px. */
export const SCALE_LABEL_GAP = 4;

/**
 * Where each number under a bar `trackWidth` px wide goes, given a rough width per character.
 * Each sits centred under its point, kept inside the bar; when two would touch, the later one
 * moves right just enough (and "100%" stays at the right end, pushing the others back left).
 * On a bar too narrow for all of them, "0" is dropped: the left end is clearly empty.
 */
export function dvScaleLabelPlaces(trackWidth: number, charWidth: number): ScaleLabelPlace[] {
  const place = (labels: readonly { text: string; at: number }[]): ScaleLabelPlace[] => {
    const placed = labels.map(({ text, at }) => {
      const width = Math.ceil(text.length * charWidth);
      const centred = (at / 100) * trackWidth - width / 2;
      return { text, width, left: Math.min(Math.max(0, centred), trackWidth - width) };
    });
    for (let i = 1; i < placed.length; i++) {
      const before = placed[i - 1];
      placed[i].left = Math.max(placed[i].left, before.left + before.width + SCALE_LABEL_GAP);
    }
    for (let i = placed.length - 1; i >= 0; i--) {
      const limit =
        i === placed.length - 1
          ? trackWidth - placed[i].width
          : placed[i + 1].left - SCALE_LABEL_GAP - placed[i].width;
      placed[i].left = Math.min(placed[i].left, limit);
    }
    return placed;
  };
  const all = place(DV_SCALE_LABELS);
  if (all[0].left >= 0) {
    return all;
  }
  return place(DV_SCALE_LABELS.slice(1)).map((label) => ({
    ...label,
    left: Math.max(0, label.left),
  }));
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

/** How much of a bar's height must be on screen before it fills. */
export const BAR_VISIBLE_FRACTION = 0.3;
/** A bar already on screen when the page opens waits this long, for its card to start rising. */
export const BAR_OPEN_DELAY = 150;
/** The gap between one bar starting to fill and the next, when several come into view together. */
export const BAR_STAGGER = 70;
/** Bars further along a sequence all start at this delay after the first, so none waits long. */
export const BAR_STAGGER_MAX = 420;

/**
 * Whether enough of a bar is inside the visible part of the page to fill it: at least
 * BAR_VISIBLE_FRACTION of its height. Tops are measured the same way (e.g. both from the top of
 * the window). A bar or viewport with no height, such as one on a hidden screen, is never visible.
 */
export function barInView(
  barTop: number,
  barHeight: number,
  viewTop: number,
  viewHeight: number,
): boolean {
  if (!(barHeight > 0) || !(viewHeight > 0)) {
    return false;
  }
  const shown =
    Math.min(barTop + barHeight, viewTop + viewHeight) - Math.max(barTop, viewTop);
  return shown > 0 && shown >= barHeight * BAR_VISIBLE_FRACTION - 1e-9;
}

/**
 * How long a bar that just came into view waits before filling, at time `now` (ms), when the
 * bar before it in the sequence started (or will start) at `lastStart`, or null for none yet.
 * `onOpen`: the bar was in view as the page opened. Bars coming in together start BAR_STAGGER
 * apart; one coming in on its own, after the others have started, fills at once.
 */
export function barFillDelay(now: number, lastStart: number | null, onOpen: boolean): number {
  const base = onOpen ? BAR_OPEN_DELAY : 0;
  if (lastStart === null) {
    return base;
  }
  const next = lastStart + BAR_STAGGER - now;
  return Math.max(base, Math.min(next, base + BAR_STAGGER_MAX));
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

/** How far a removed past scan slides, to the left, while it fades. */
export const ROW_SLIDE = 12;

export type RowRemoval = { fade: number; collapse: number; slide: number };

/**
 * How a removed past scan goes: it fades and slides a little, then its space closes. Under
 * Reduce Motion it simply disappears.
 */
export function rowRemoval(reduced: boolean): RowRemoval {
  return reduced
    ? { fade: 0, collapse: 0, slide: 0 }
    : { fade: DURATION.rowFade, collapse: DURATION.rowCollapse, slide: ROW_SLIDE };
}

/** How long the past scans take to fade out after "Clear all". At once under Reduce Motion. */
export function clearFadeDuration(reduced: boolean): number {
  return reduced ? 0 : DURATION.clearFade;
}

/**
 * Whether past scans come in one after another: only for the first list after the page opens.
 * Going back to it from a saved result shows it as it was, since it stayed mounted.
 */
export function playsHistoryEntrance(firstList: boolean): boolean {
  return firstList;
}

/** The size a check starts at when it pops in. */
export const CHECK_POP_FROM = 0.6;
/** The gap between one check popping in and the next, after "Confirm all values I checked". */
export const CHECK_STAGGER = 30;
/** Checks further down all start at this delay, so the whole set is quick. */
export const CHECK_STAGGER_MAX = 240;

export type CheckPop = { scale: number; opacity: number; delay: number; animate: boolean };

/**
 * Where a newly confirmed check starts: small and clear, then it springs to full size after
 * `delay`. Under Reduce Motion it is simply there.
 */
export function checkPop(delay: number, reduced: boolean): CheckPop {
  return reduced
    ? { scale: 1, opacity: 1, delay: 0, animate: false }
    : { scale: CHECK_POP_FROM, opacity: 0, delay: Math.max(0, delay), animate: true };
}

/**
 * The delay of each value that "Confirm all" newly confirms, in the order shown: 0, 30, 60…
 * Values that were already confirmed, or stay unconfirmed, get none.
 */
export function confirmAllDelays(
  shown: readonly { path: string; before: boolean; after: boolean }[],
): Record<string, number> {
  const delays: Record<string, number> = {};
  let order = 0;
  for (const { path, before, after } of shown) {
    if (after && !before) {
      delays[path] = Math.min(order * CHECK_STAGGER, CHECK_STAGGER_MAX);
      order += 1;
    }
  }
  return delays;
}

/** How long a row takes to tint when its value is confirmed or unconfirmed. */
export function tintDuration(reduced: boolean): number {
  return reduced ? 0 : DURATION.tint;
}

/** The size the confirm question's card starts at; it is full size at once under Reduce Motion. */
export function dialogEntrance(reduced: boolean): { scale: number; duration: number } {
  return reduced ? { scale: 1, duration: 0 } : { scale: 0.96, duration: DURATION.dialog };
}
