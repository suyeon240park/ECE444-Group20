import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  barStart,
  CARD_RISE,
  CARD_STAGGER,
  CARD_STAGGER_MAX,
  cardEntrance,
  DURATION,
  DV_BAR_INTRO,
  DV_LOT_ZONE,
  DV_LOT_ZONE_LABEL,
  DV_TICKS,
  dvBarCapped,
  dvBarFraction,
  dvCapLabel,
  dvMeaning,
  dvScaleLabelPlaces,
  dvZoneFractions,
  SCALE_LABEL_GAP,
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
  assert.match(DV_BAR_INTRO, /full day's value one serving gives/);
  assert.match(DV_BAR_INTRO, /5% or less is a little, 15% or more is a lot/);
});

test('the shaded "a lot" zone runs from 15% to the end of the bar', () => {
  assert.deepEqual(DV_LOT_ZONE, { from: 15, to: 100 });
  assert.deepEqual(dvZoneFractions(), { left: 0.15, width: 0.85 });
  assert.equal(DV_LOT_ZONE_LABEL, 'a lot: 15% or more');
});

test("the line above a bar uses only the server's words", () => {
  assert.equal(dvMeaning(22, 'a lot'), "22% of a day's value · a lot");
  assert.equal(dvMeaning(3, 'a little'), "3% of a day's value · a little");
  assert.equal(dvMeaning(12, null), "12% of a day's value");
  assert.equal(dvMeaning(177, 'a lot'), "177% of a day's value · a lot");
});

test('a value over 100% fills the bar and is marked as cut off', () => {
  for (const value of [0, 3, 15, 100, Number.NaN, null, undefined]) {
    assert.equal(dvBarCapped(value), false);
  }
  assert.equal(dvBarCapped(101), true);
  assert.equal(dvBarCapped(177), true);
  assert.equal(dvBarFraction(177), 1);
  assert.equal(dvCapLabel(177), '177% ▸');
});

function assertApart(places, width) {
  for (const place of places) {
    assert.ok(place.left >= 0, `${place.text} starts inside the bar`);
    assert.ok(place.left + place.width <= width, `${place.text} ends inside the bar`);
  }
  for (let i = 1; i < places.length; i++) {
    const before = places[i - 1];
    assert.ok(
      places[i].left >= before.left + before.width + SCALE_LABEL_GAP,
      `${before.text} and ${places[i].text} do not touch`,
    );
  }
}

test('the numbers under a bar never touch, at phone widths', () => {
  // Bars on about 375 px and 320 px screens, at normal and large text sizes.
  for (const [width, charWidth] of [
    [317, 7.3],
    [262, 7.3],
    [262, 9.5],
    [200, 7.3],
  ]) {
    const places = dvScaleLabelPlaces(width, charWidth);
    assert.deepEqual(
      places.map((place) => place.text),
      ['0', '5%', '15%', '100%'],
    );
    assertApart(places, width);
    const end = places[3];
    assert.equal(end.left + end.width, width, '100% sits at the right end');
  }
});

test('mark numbers sit centred under their marks when there is room', () => {
  const places = dvScaleLabelPlaces(1000, 7);
  const centre = (place) => place.left + place.width / 2;
  assert.equal(places[0].left, 0);
  assert.equal(centre(places[1]), 50);
  assert.equal(centre(places[2]), 150);
});

test('on a bar too narrow for all four numbers, "0" goes first', () => {
  const places = dvScaleLabelPlaces(80, 7.3);
  assert.deepEqual(
    places.map((place) => place.text),
    ['5%', '15%', '100%'],
  );
  assertApart(places, 80);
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
