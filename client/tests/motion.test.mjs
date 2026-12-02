import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DURATION, SCREEN_SLIDE, screenEntrance } from '../src/motionRules.ts';

test('a new screen comes from the right and an earlier one from the left', () => {
  assert.deepEqual(screenEntrance('forward', false), {
    opacity: 0,
    x: SCREEN_SLIDE,
    duration: DURATION.screen,
  });
  assert.equal(screenEntrance('back', false).x, -SCREEN_SLIDE);
});

test('a replacement only fades', () => {
  assert.deepEqual(screenEntrance('replace', false), {
    opacity: 0,
    x: 0,
    duration: DURATION.screen,
  });
});

test('a screen that was already there stays as it is', () => {
  for (const reduced of [false, true]) {
    assert.deepEqual(screenEntrance('none', reduced), { opacity: 1, x: 0, duration: 0 });
  }
});

test('nothing moves under Reduce Motion, and the fade is shorter', () => {
  for (const change of ['forward', 'back', 'replace']) {
    assert.deepEqual(screenEntrance(change, true), {
      opacity: 0,
      x: 0,
      duration: DURATION.reducedFade,
    });
  }
  assert.ok(DURATION.reducedFade < DURATION.screen);
});

test('a slide stays inside the 16 px side padding of the page', () => {
  assert.ok(SCREEN_SLIDE <= 16);
});
