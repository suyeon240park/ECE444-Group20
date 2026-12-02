import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHECK_POP_FROM,
  CHECK_STAGGER,
  CHECK_STAGGER_MAX,
  checkPop,
  clearFadeDuration,
  confirmAllDelays,
  dialogEntrance,
  DURATION,
  playsHistoryEntrance,
  ROW_SLIDE,
  rowRemoval,
  tintDuration,
} from '../src/motionRules.ts';

test('a removed past scan fades, slides a little, then closes its space in about 250 ms', () => {
  const removal = rowRemoval(false);
  assert.deepEqual(removal, {
    fade: DURATION.rowFade,
    collapse: DURATION.rowCollapse,
    slide: ROW_SLIDE,
  });
  assert.ok(removal.fade + removal.collapse >= 200 && removal.fade + removal.collapse <= 300);
  assert.ok(removal.slide > 0 && removal.slide <= 16);
});

test('under Reduce Motion a removed past scan simply disappears', () => {
  assert.deepEqual(rowRemoval(true), { fade: 0, collapse: 0, slide: 0 });
});

test('"Clear all" fades the rows out together, at once under Reduce Motion', () => {
  assert.equal(clearFadeDuration(false), DURATION.clearFade);
  assert.equal(clearFadeDuration(true), 0);
});

test('past scans come in one after another only in the first list after the page opens', () => {
  assert.equal(playsHistoryEntrance(true), true);
  // Back from a saved result: the page stayed mounted and is shown as it was.
  assert.equal(playsHistoryEntrance(false), false);
});

test('a newly confirmed check pops in from small, after its delay', () => {
  assert.deepEqual(checkPop(0, false), {
    scale: CHECK_POP_FROM,
    opacity: 0,
    delay: 0,
    animate: true,
  });
  assert.equal(CHECK_POP_FROM, 0.6);
  assert.equal(checkPop(60, false).delay, 60);
  assert.equal(checkPop(-5, false).delay, 0);
});

test('under Reduce Motion a check is simply there, with no delay', () => {
  assert.deepEqual(checkPop(90, true), { scale: 1, opacity: 1, delay: 0, animate: false });
});

test('"Confirm all" staggers only the values it newly confirms, in the order shown', () => {
  const delays = confirmAllDelays([
    { path: 'serving', before: false, after: true },
    { path: 'servings', before: true, after: true },
    { path: 'fat', before: false, after: false },
    { path: 'sodium', before: false, after: true },
    { path: 'sugars', before: false, after: true },
  ]);
  assert.deepEqual(delays, { serving: 0, sodium: CHECK_STAGGER, sugars: 2 * CHECK_STAGGER });
  assert.equal(CHECK_STAGGER, 30);
});

test('a long list of checks never waits longer than the cap', () => {
  const shown = Array.from({ length: 40 }, (_, i) => ({
    path: `v${i}`,
    before: false,
    after: true,
  }));
  const delays = Object.values(confirmAllDelays(shown));
  assert.equal(Math.max(...delays), CHECK_STAGGER_MAX);
  assert.deepEqual(confirmAllDelays([]), {});
});

test('a confirmed row tints in about 200 ms, at once under Reduce Motion', () => {
  assert.equal(tintDuration(false), DURATION.tint);
  assert.equal(DURATION.tint, 200);
  assert.equal(tintDuration(true), 0);
});

test('the confirm question settles in from slightly smaller, full size under Reduce Motion', () => {
  const entrance = dialogEntrance(false);
  assert.ok(entrance.scale < 1 && entrance.scale >= 0.9);
  assert.equal(entrance.duration, DURATION.dialog);
  assert.deepEqual(dialogEntrance(true), { scale: 1, duration: 0 });
});
