import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  containRect,
  DURATION,
  foundHold,
  HOME_RISE,
  homeEntrance,
  PULSE_LOW,
  scanLook,
} from '../src/motionRules.ts';

test('a photo being checked gets the sweeping line and no frame yet', () => {
  assert.deepEqual(scanLook('checking', false), { sweep: true, frame: 'none', check: false });
});

test('a barcode read closes the brackets in, with the check', () => {
  assert.deepEqual(scanLook('found', false), { sweep: false, frame: 'snap', check: true });
});

test('no barcode: the line stops and nothing else is drawn', () => {
  for (const reduced of [false, true]) {
    assert.deepEqual(scanLook('stopped', reduced), { sweep: false, frame: 'none', check: false });
  }
});

test('nothing moves over the photo under Reduce Motion: a still frame instead', () => {
  assert.deepEqual(scanLook('checking', true), { sweep: false, frame: 'static', check: false });
  assert.deepEqual(scanLook('found', true), { sweep: false, frame: 'static', check: true });
});

test('the scan screen stays about 300 ms for the snap, and not at all under Reduce Motion', () => {
  assert.equal(foundHold(false), DURATION.snap);
  assert.ok(DURATION.snap >= 250 && DURATION.snap <= 350);
  assert.equal(foundHold(true), 0);
});

test('the scan card rises 12 px on first launch only', () => {
  assert.deepEqual(homeEntrance(true, false), { opacity: 0, y: HOME_RISE, duration: DURATION.rise });
  assert.equal(HOME_RISE, 12);
  for (const reduced of [false, true]) {
    assert.deepEqual(homeEntrance(false, reduced), { opacity: 1, y: 0, duration: 0 });
  }
});

test('under Reduce Motion the first home screen only fades, briefly', () => {
  assert.deepEqual(homeEntrance(true, true), { opacity: 0, y: 0, duration: DURATION.reducedFade });
});

test('the pulse is gentle and slow', () => {
  assert.ok(PULSE_LOW >= 0.5 && PULSE_LOW < 1);
  assert.ok(DURATION.pulse >= 600);
});

test('a wide photo sits centred top to bottom in a taller box', () => {
  assert.deepEqual(containRect({ width: 300, height: 200 }, { width: 600, height: 200 }), {
    x: 0,
    y: 50,
    width: 300,
    height: 100,
  });
});

test('a tall photo sits centred left to right', () => {
  assert.deepEqual(containRect({ width: 400, height: 200 }, { width: 100, height: 200 }), {
    x: 150,
    y: 0,
    width: 100,
    height: 200,
  });
});

test('an unknown or empty size covers the whole box', () => {
  const whole = { x: 0, y: 0, width: 320, height: 218 };
  assert.deepEqual(containRect({ width: 320, height: 218 }, null), whole);
  assert.deepEqual(containRect({ width: 320, height: 218 }, undefined), whole);
  assert.deepEqual(containRect({ width: 320, height: 218 }, { width: 0, height: 10 }), whole);
  assert.deepEqual(containRect({ width: 0, height: 0 }, { width: 10, height: 10 }), {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
});
