import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  barStart,
  CARD_RISE,
  CARD_STAGGER,
  CARD_STAGGER_MAX,
  cardEntrance,
  DURATION,
  DV_TICKS,
  dvBarFraction,
  dvTickLegend,
  playsResultsEntrance,
  revealDuration,
  sourcesLayout,
} from '../src/motionRules.ts';

test('the results cards come in only when the page opens', () => {
  assert.equal(playsResultsEntrance('forward'), true);
  assert.equal(playsResultsEntrance('replace'), true);
  // Going back to the page, or a render where nothing changed, shows it as it was.
  assert.equal(playsResultsEntrance('back'), false);
  assert.equal(playsResultsEntrance('none'), false);
});

test('each card starts a little lower and a little later than the one above', () => {
  assert.deepEqual(cardEntrance(0, true, false), {
    opacity: 0,
    y: CARD_RISE,
    delay: 0,
    duration: DURATION.card,
  });
  assert.equal(cardEntrance(1, true, false).delay, CARD_STAGGER);
  assert.equal(cardEntrance(2, true, false).delay, 2 * CARD_STAGGER);
  assert.equal(CARD_RISE, 12);
  assert.equal(CARD_STAGGER, 50);
});

test('the whole entrance takes about 400 ms, however many cards there are', () => {
  for (const index of [3, 4, 7, 20]) {
    const card = cardEntrance(index, true, false);
    assert.equal(card.delay, CARD_STAGGER_MAX);
    assert.ok(card.delay + card.duration <= 400);
  }
  assert.equal(cardEntrance(-1, true, false).delay, 0);
});

test('no card moves when the page is not opening or under Reduce Motion', () => {
  const still = { opacity: 1, y: 0, delay: 0, duration: 0 };
  for (const index of [0, 2, 5]) {
    assert.deepEqual(cardEntrance(index, false, false), still);
    assert.deepEqual(cardEntrance(index, true, true), still);
    assert.deepEqual(cardEntrance(index, false, true), still);
  }
});

test('a %DV bar fills to its value and stops at 100%', () => {
  assert.equal(dvBarFraction(0), 0);
  assert.equal(dvBarFraction(5), 0.05);
  assert.equal(dvBarFraction(15), 0.15);
  assert.equal(dvBarFraction(100), 1);
  assert.equal(dvBarFraction(177), 1);
});

test('a %DV bar is empty for values it cannot show', () => {
  for (const value of [-3, Number.NaN, Number.POSITIVE_INFINITY, null, undefined]) {
    assert.equal(dvBarFraction(value), 0);
  }
});

test('the marks are Health Canada\'s 5% and 15%, explained once', () => {
  assert.deepEqual(
    DV_TICKS.map((tick) => tick.percent),
    [5, 15],
  );
  assert.equal(dvTickLegend(), '5% a little · 15% a lot');
});

test('bars fill from empty, or are full at once under Reduce Motion', () => {
  assert.equal(barStart(false), 0);
  assert.equal(barStart(true), 1);
});

test('one source is shown as it is, several behind a toggle', () => {
  assert.equal(sourcesLayout(0), 'none');
  assert.equal(sourcesLayout(1), 'inline');
  assert.equal(sourcesLayout(2), 'toggle');
  assert.equal(sourcesLayout(4), 'toggle');
});

test('opening a section fades briefly, or at once under Reduce Motion', () => {
  assert.equal(revealDuration(false), DURATION.reveal);
  assert.ok(DURATION.reveal > 0 && DURATION.reveal <= 250);
  assert.equal(revealDuration(true), 0);
});
