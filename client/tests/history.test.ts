/** Tests for src/history.ts. Run with `npm test` (Node's built-in runner, no dependency). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createHistory, HISTORY_LIMIT, type Storage } from '../src/history.ts';

const INDEX = 'past-scans/index';
const ENTRY = 'past-scans/entry/';
const mock = (name: string) =>
  JSON.parse(readFileSync(new URL(`../src/mocks/${name}.json`, import.meta.url), 'utf8'));

/** A product result for a barcode, as the backend sends it. */
function product(barcode: string | null, name = `Product ${barcode}`) {
  const analysis = mock('complete');
  analysis.product = { ...analysis.product, barcode, name, brand: 'Brand' };
  return analysis;
}

function confirmed(barcode: string, name = 'Confirmed') {
  return { ...product(barcode, name), next_step: null };
}

/** Storage in memory. Each call takes a turn of the event loop, so unserialized saves race. */
function memory() {
  const data = new Map<string, string>();
  const fail = new Set<string>();
  const call = async (name: string, key = '') => {
    await new Promise((resolve) => setImmediate(resolve));
    if (fail.has(name) || fail.has(`${name} ${key}`)) {
      throw new Error(`${name} failed`);
    }
  };
  const storage: Storage = {
    async getItem(key) {
      await call('getItem', key);
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      await call('setItem', key);
      data.set(key, value);
    },
    async removeItem(key) {
      await call('removeItem', key);
      data.delete(key);
    },
    async getAllKeys() {
      await call('getAllKeys');
      return [...data.keys()];
    },
  };
  return { data, fail, storage };
}

function setup() {
  const store = memory();
  const errors: unknown[] = [];
  let minute = 0;
  const history = createHistory(store.storage, {
    now: () => new Date(Date.UTC(2026, 10, 1, 0, minute++)),
    onError: (error) => errors.push(error),
  });
  const names = async () => (await history.list()).map((entry) => entry.name);
  return { ...store, errors, history, names };
}

test('starts empty', async () => {
  const { history } = setup();
  assert.deepEqual(await history.list(), []);
});

test('saves the full result, with barcode, name, brand and date', async () => {
  const { history, data } = setup();
  const analysis = product('0001');
  await history.save(analysis, 'scan');
  const [entry] = await history.list();
  assert.deepEqual(entry.analysis, analysis);
  assert.equal(entry.barcode, '0001');
  assert.equal(entry.name, 'Product 0001');
  assert.equal(entry.brand, 'Brand');
  assert.equal(entry.savedAt, '2026-11-01T00:00:00.000Z');
  assert.equal(entry.confirmedFromPhoto, false);
  assert.equal(data.size, 2);
});

test('is still there for a new app start', async () => {
  const { history, storage } = setup();
  await history.save(product('1'), 'scan');
  assert.equal((await createHistory(storage).list()).length, 1);
});

test('lists newest first', async () => {
  const { history, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  await history.save(product('2', 'b'), 'scan');
  assert.deepEqual(await names(), ['b', 'a']);
});

test('rescanning moves the entry to the top with the new result', async () => {
  const { history, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  await history.save(product('2', 'b'), 'scan');
  await history.save(product('1', 'a again'), 'scan');
  assert.deepEqual(await names(), ['a again', 'b']);
});

test('the UPC-A and EAN-13 forms of a barcode are one entry', async () => {
  const { history, names } = setup();
  await history.save(product('065633132832', 'upc'), 'scan');
  await history.save(product('0065633132832', 'ean'), 'scan');
  assert.deepEqual(await names(), ['ean']);
});

test('keeps the newest 50 and deletes what the oldest held', async () => {
  const { history, data, names } = setup();
  for (let i = 1; i <= HISTORY_LIMIT + 3; i += 1) {
    await history.save(product(String(i), String(i)), 'scan');
  }
  const listed = await names();
  assert.equal(HISTORY_LIMIT, 50);
  assert.equal(listed.length, 50);
  assert.equal(listed[0], '53');
  assert.equal(listed[49], '4');
  assert.equal(data.size, 51);
});

test('rescanning the oldest of 50 drops nothing', async () => {
  const { history, names } = setup();
  for (let i = 1; i <= HISTORY_LIMIT; i += 1) {
    await history.save(product(String(i), String(i)), 'scan');
  }
  await history.save(product('1', '1'), 'scan');
  const listed = await names();
  assert.equal(listed.length, 50);
  assert.equal(listed[0], '1');
});

test('confirmed photo values update the entry of their barcode', async () => {
  const { history } = setup();
  await history.save(product('1'), 'scan');
  await history.save(confirmed('1'), 'photo');
  const entries = await history.list();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, 'Confirmed');
  assert.equal(entries[0].confirmedFromPhoto, true);
});

test('a rescan moves a confirmed entry up but keeps its confirmed values and date', async () => {
  const { history } = setup();
  await history.save(confirmed('1'), 'photo');
  await history.save(product('2'), 'scan');
  await history.save(product('1', 'From the database'), 'scan');
  const [top, next] = await history.list();
  assert.equal(top.name, 'Confirmed');
  assert.equal(top.confirmedFromPhoto, true);
  assert.equal(top.savedAt, '2026-11-01T00:00:00.000Z');
  assert.equal(next.barcode, '2');
});

test('looking up again replaces confirmed values', async () => {
  const { history } = setup();
  await history.save(confirmed('1'), 'photo');
  await history.save(product('1', 'From the database'), 'refresh');
  const [entry] = await history.list();
  assert.equal(entry.name, 'From the database');
  assert.equal(entry.confirmedFromPhoto, false);
});

test('each result without a barcode is its own entry', async () => {
  const { history } = setup();
  const analysis = mock('nutrition_only');
  assert.equal(analysis.product.barcode, null);
  await history.save(analysis, 'photo');
  await history.save(analysis, 'photo');
  const entries = await history.list();
  assert.equal(entries.length, 2);
  assert.notEqual(entries[0].id, entries[1].id);
});

test('every kind of result can be saved and read back', async () => {
  const { history, errors } = setup();
  const kinds = [
    'complete',
    'incomplete',
    'nutrition_only',
    'flagged',
    'multiple_flags',
    'no_flags',
    'sections_unavailable',
  ];
  for (const [index, kind] of kinds.entries()) {
    const analysis = mock(kind);
    await history.save(
      { ...analysis, product: { ...analysis.product, barcode: String(index + 1) } },
      'scan',
    );
  }
  assert.deepEqual(errors, []);
  assert.equal((await history.list()).length, kinds.length);
});

test('saves at the same time lose nothing', async () => {
  const { history, names } = setup();
  await Promise.all(
    Array.from({ length: 10 }, (_, i) => history.save(product(String(i + 1), `${i + 1}`), 'scan')),
  );
  assert.deepEqual(await names(), ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1']);
});

test('a save and a remove at the same time both happen', async () => {
  const { history, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  const [{ id }] = await history.list();
  await Promise.all([history.save(product('2', 'b'), 'scan'), history.remove(id)]);
  assert.deepEqual(await names(), ['b']);
});

test('a list asked for during a save includes it', async () => {
  const { history, names } = setup();
  void history.save(product('1', 'a'), 'scan');
  assert.deepEqual(await names(), ['a']);
});

test('removes one, and its data', async () => {
  const { history, data, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  await history.save(product('2', 'b'), 'scan');
  const entry = (await history.list()).find((e) => e.name === 'a');
  await history.remove(entry!.id);
  assert.deepEqual(await names(), ['b']);
  assert.equal(data.size, 2);
});

test('clears everything of its own, even lost entries, and nothing else', async () => {
  const { history, data } = setup();
  await history.save(product('1'), 'scan');
  data.set(`${ENTRY}lost`, 'not in the index');
  data.set('something-else', 'kept');
  await history.clear();
  assert.deepEqual([...data.keys()], ['something-else']);
  assert.deepEqual(await history.list(), []);
});

test('corrupt, missing and other-version entries are skipped', async () => {
  const { history, data, names } = setup();
  for (const barcode of ['1', '2', '3', '4', '5', '6']) {
    await history.save(product(barcode, barcode), 'scan');
  }
  const key = (barcode: string) => `${ENTRY}barcode-${barcode.padStart(14, '0')}`;
  const changed = (barcode: string, change: (entry: any) => void) => {
    const entry = JSON.parse(data.get(key(barcode))!);
    change(entry);
    data.set(key(barcode), JSON.stringify(entry));
  };
  data.set(key('1'), '{"version":1,"id":');
  data.delete(key('2'));
  changed('3', (entry) => (entry.version = 99));
  changed('4', (entry) => delete entry.analysis.product.nutrition);
  changed('5', (entry) => (entry.savedAt = 'yesterday'));
  assert.deepEqual(await names(), ['6']);
  // A rescan repairs one.
  await history.save(product('1', '1 again'), 'scan');
  assert.deepEqual(await names(), ['1 again', '6']);
});

test('a corrupt index is rebuilt from the entries, newest first', async () => {
  const { history, data, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  await history.save(product('2', 'b'), 'scan');
  for (const broken of ['{oops', '{}', '[1]', 'null']) {
    data.set(INDEX, broken);
    assert.deepEqual(await names(), ['b', 'a']);
  }
  await history.save(product('3', 'c'), 'scan');
  assert.deepEqual(await names(), ['c', 'b', 'a']);
});

test('one unreadable entry does not hide the others', async () => {
  const { history, fail, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  await history.save(product('2', 'b'), 'scan');
  fail.add(`getItem ${ENTRY}barcode-00000000000001`);
  assert.deepEqual(await names(), ['b']);
});

for (const operation of ['getItem', 'setItem']) {
  test(`save does not reject when ${operation} fails, and works again afterwards`, async () => {
    const { history, fail, errors, names } = setup();
    await history.save(product('1', 'a'), 'scan');
    fail.add(operation);
    await history.save(product('2', 'b'), 'scan');
    assert.equal(errors.length, 1);
    fail.clear();
    assert.deepEqual(await names(), ['a']);
    await history.save(product('3', 'c'), 'scan');
    assert.deepEqual(await names(), ['c', 'a']);
  });
}

test('a failed index write keeps the earlier entries listed', async () => {
  const { history, fail, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  fail.add(`setItem ${INDEX}`);
  await history.save(product('2', 'b'), 'scan');
  fail.clear();
  assert.deepEqual(await names(), ['a']);
});

test('a result the results page could not show is not saved', async () => {
  const { history, errors, data } = setup();
  for (const bad of [null, {}, { ...product('1'), product: null }] as any[]) {
    await history.save(bad, 'scan');
  }
  assert.equal(errors.length, 3);
  assert.equal(data.size, 0);
});

test('list, remove and clear report a storage failure', async () => {
  const { history, fail, names } = setup();
  await history.save(product('1', 'a'), 'scan');
  const [{ id }] = await history.list();
  fail.add('getItem');
  await assert.rejects(history.list());
  fail.clear();
  fail.add('removeItem');
  await assert.rejects(history.remove(id));
  await assert.rejects(history.clear());
  fail.clear();
  assert.deepEqual(await names(), ['a']);
});
