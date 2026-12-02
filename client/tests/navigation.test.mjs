import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  entry,
  nearest,
  popTo,
  push,
  replace,
  showResults,
  stackChange,
  top,
} from '../src/navigation.ts';

const kinds = (stack) => stack.map((item) => item.screen.kind);
const open = (stack, screen) => push(stack, top(stack).id, entry(screen));
const home = () => [entry({ kind: 'scan' })];
const OLD = { name: 'old' };
const NEW = { name: 'new' };
const loading = { kind: 'loading', barcode: '1' };
const error = { kind: 'error', barcode: '1', code: 'x', message: 'x' };
const oldResults = { kind: 'results', analysis: OLD };
const photo = { kind: 'photo', barcode: null };
const confirm = { kind: 'confirm', reading: { status: 'not_found' }, barcode: null };

test('a finished lookup replaces the loading screen', () => {
  let stack = open(home(), loading);
  stack = showResults(stack, top(stack).id, NEW);
  assert.deepEqual(kinds(stack), ['scan', 'results']);
  assert.deepEqual(kinds(popTo(stack, stack.length - 1)), ['scan']);
});

test('an answer for a screen that was left is ignored', () => {
  const waiting = open(home(), loading);
  const { id } = top(waiting);
  const left = popTo(waiting, 1);
  assert.equal(showResults(left, id, NEW), left);
  assert.equal(replace(left, id, entry(error)), left);
  const again = open(left, loading);
  assert.equal(showResults(again, id, NEW), again);
});

test('a double tap opens a screen once', () => {
  const stack = home();
  const once = push(stack, stack[0].id, entry(loading));
  assert.equal(push(once, stack[0].id, entry(loading)), once);
});

test('a failed retry goes back to the results it started from', () => {
  let stack = open(open(home(), oldResults), loading);
  stack = replace(stack, top(stack).id, entry(error));
  assert.deepEqual(kinds(stack), ['scan', 'results', 'error']);
  assert.equal(top(popTo(stack, 2)).screen.analysis, OLD);
});

test('a successful retry replaces the older results', () => {
  let stack = open(open(home(), oldResults), loading);
  stack = showResults(stack, top(stack).id, NEW);
  assert.deepEqual(kinds(stack), ['scan', 'results']);
  assert.equal(top(stack).screen.analysis, NEW);
});

test('confirming a photo drops every step that led to it', () => {
  for (const start of [error, oldResults]) {
    let stack = open(open(open(home(), start), photo), confirm);
    stack = showResults(stack, top(stack).id, NEW);
    assert.deepEqual(kinds(stack), ['scan', 'results']);
  }
});

test('Back goes one step at a time and never past home', () => {
  let stack = open(open(open(home(), error), photo), confirm);
  const seen = [];
  for (let i = 0; i < 5; i += 1) {
    stack = popTo(stack, stack.length - 1);
    seen.push(top(stack).screen.kind);
  }
  assert.deepEqual(seen, ['photo', 'error', 'scan', 'scan', 'scan']);
});

test('the scroll position is kept for the way back', () => {
  let stack = open(home(), oldResults);
  const ingredient = entry({ kind: 'ingredient', analysis: OLD, ingredientId: 'salt' });
  stack = push(stack, top(stack).id, ingredient, 640);
  assert.equal(nearest(stack, 'results').screen.analysis, OLD);
  assert.equal(top(popTo(stack, 2)).scrollY, 640);
});

test('a past scan goes back to the list, then home', () => {
  let stack = open(open(home(), { kind: 'history' }), oldResults);
  assert.deepEqual(kinds(stack), ['scan', 'history', 'results']);
  stack = popTo(stack, 2);
  assert.equal(top(stack).screen.kind, 'history');
  assert.equal(nearest(stack, 'results'), null);
  assert.deepEqual(kinds(popTo(stack, 1)), ['scan']);
});

test('looking a past scan up again keeps the list to go back to', () => {
  const saved = open(open(home(), { kind: 'history' }), oldResults);
  const waiting = open(saved, loading);
  assert.deepEqual(kinds(showResults(waiting, top(waiting).id, NEW)), ['scan', 'history', 'results']);
  const failed = replace(waiting, top(waiting).id, entry(error));
  assert.equal(top(popTo(failed, failed.length - 1)).screen.analysis, OLD);
});

test('confirming a photo for a past scan keeps the list to go back to', () => {
  let stack = open(open(open(open(home(), { kind: 'history' }), oldResults), photo), confirm);
  stack = showResults(stack, top(stack).id, NEW);
  assert.deepEqual(kinds(stack), ['scan', 'history', 'results']);
});

test('opening a screen is forward, leaving it is back', () => {
  const start = home();
  const results = open(start, oldResults);
  const ingredient = open(results, { kind: 'ingredient', analysis: OLD, ingredientId: 'salt' });
  assert.equal(stackChange(start, results), 'forward');
  assert.equal(stackChange(results, ingredient), 'forward');
  assert.equal(stackChange(ingredient, popTo(ingredient, 2)), 'back');
  // Several steps at once, e.g. "Scan another product" or a quick double Back.
  assert.equal(stackChange(ingredient, popTo(ingredient, 1)), 'back');
});

test('an answer that takes the place of its own steps is a replacement', () => {
  const waiting = open(home(), loading);
  assert.equal(stackChange(waiting, showResults(waiting, top(waiting).id, NEW)), 'replace');
  assert.equal(stackChange(waiting, replace(waiting, top(waiting).id, entry(error))), 'replace');
  // A retry from older results, and a confirmed photo, both end on a shorter stack.
  const retry = open(open(home(), oldResults), loading);
  assert.equal(stackChange(retry, showResults(retry, top(retry).id, NEW)), 'replace');
  const confirming = open(open(home(), photo), confirm);
  const confirmed = showResults(confirming, top(confirming).id, NEW);
  assert.equal(stackChange(confirming, confirmed), 'replace');
});

test('nothing changed while the same screen is on top', () => {
  const stack = open(home(), loading);
  assert.equal(stackChange(stack, stack), 'none');
  assert.equal(stackChange(stack, [...stack]), 'none');
  assert.equal(stackChange(stack, popTo(stack, 5)), 'none');
});

test('changes drawn together count as one', () => {
  const results = open(home(), oldResults);
  const there = open(results, { kind: 'ingredient', analysis: OLD, ingredientId: 'salt' });
  assert.equal(stackChange(results, popTo(there, 2)), 'none');
  const elsewhere = open(popTo(results, 1), loading);
  assert.equal(stackChange(results, elsewhere), 'replace');
});
