/**
 * Past scans, kept on this device only. Each entry is a full snapshot of one result, so it
 * opens without the server. One storage key per entry, plus an index of ids, newest first.
 *
 * The storage is passed in (`historyStore.ts` gives it AsyncStorage), so this file has no
 * React Native imports and its tests run in Node.
 */
import type { AnalysisResult } from './productResult';

export const HISTORY_LIMIT = 50;

/** Version of the saved format. Entries saved in another format are skipped, not guessed at. */
const VERSION = 1;
const PREFIX = 'past-scans/';
const ENTRY_PREFIX = `${PREFIX}entry/`;
const INDEX_KEY = `${PREFIX}index`;

/** The part of AsyncStorage this needs. */
export type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
};

export type HistoryEntry = {
  version: number;
  id: string;
  barcode: string | null;
  name: string | null;
  brand: string | null;
  /** When this result was received, as an ISO date. */
  savedAt: string;
  /** True when the result includes values the user confirmed from a Nutrition Facts photo. */
  confirmedFromPhoto: boolean;
  analysis: AnalysisResult;
};

/**
 * How a result came about:
 * - `scan`: a lookup of a scanned barcode. It never replaces confirmed photo values: an entry
 *   that has them keeps its result and only moves to the top.
 * - `refresh`: "Look up again" on a saved result, which the user was warned about.
 * - `photo`: values the user confirmed from a Nutrition Facts photo.
 */
export type SaveReason = 'scan' | 'refresh' | 'photo';

type Options = {
  now?: () => Date;
  /** A unique id for a result that has no barcode. */
  newId?: () => string;
  /** Told about failures that are otherwise ignored. */
  onError?: (error: unknown) => void;
};

/** UPC-A and EAN-13 forms of one barcode differ only by leading zeros, so they share an entry. */
function barcodeId(barcode: string): string {
  return `barcode-${barcode.padStart(14, '0')}`;
}

let sequence = 0;
function randomId(): string {
  sequence += 1;
  return `${Date.now()}-${sequence}-${Math.random().toString(36).slice(2, 8)}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTextOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

/** A section is an object, or null when the server could not provide it. */
function isSection(value: unknown, list?: string): boolean {
  return value === null || (isObject(value) && (!list || Array.isArray(value[list])));
}

/** Whether the results page could show this; a half-written or odd entry must not crash it. */
function isAnalysis(value: unknown): value is AnalysisResult {
  if (!isObject(value) || !isObject(value.product)) {
    return false;
  }
  const { product } = value;
  return (
    (value.result === 'product' || value.result === 'nutrition_only') &&
    Array.isArray(value.missing_fields) &&
    isTextOrNull(product.barcode) &&
    isTextOrNull(product.name) &&
    isTextOrNull(product.brand) &&
    isObject(product.source) &&
    typeof product.source.retrieved_at === 'string' &&
    isObject(product.nutrition) &&
    isObject(product.nutrition.nutrients) &&
    isSection(value.next_step) &&
    isSection(value.package_nutrition, 'rows') &&
    isSection(value.explanations, 'rows') &&
    isSection(value.ingredients)
  );
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseEntry(text: string | null, id: string): HistoryEntry | null {
  const value = text === null ? null : parse(text);
  return isObject(value) &&
    value.version === VERSION &&
    value.id === id &&
    isTextOrNull(value.barcode) &&
    isTextOrNull(value.name) &&
    isTextOrNull(value.brand) &&
    typeof value.savedAt === 'string' &&
    !Number.isNaN(Date.parse(value.savedAt)) &&
    typeof value.confirmedFromPhoto === 'boolean' &&
    isAnalysis(value.analysis)
    ? (value as HistoryEntry)
    : null;
}

export function createHistory(storage: Storage, options: Options = {}) {
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? randomId;
  const onError = options.onError ?? (() => {});

  // Every operation waits for the one before it, so two saves at once cannot both read the
  // same index and lose one of the entries.
  let queue: Promise<unknown> = Promise.resolve();
  function inOrder<T>(work: () => Promise<T>): Promise<T> {
    const done = queue.then(work);
    queue = done.catch(() => {});
    return done;
  }

  /** The entry, or null when it is missing, corrupt or cannot be read. */
  async function readEntry(id: string): Promise<HistoryEntry | null> {
    try {
      return parseEntry(await storage.getItem(ENTRY_PREFIX + id), id);
    } catch (error) {
      onError(error);
      return null;
    }
  }

  /**
   * The saved ids, newest first. A corrupt index is rebuilt from the entries themselves; a
   * failed read throws, so that a save never overwrites an index it could not see.
   */
  async function readIndex(): Promise<string[]> {
    const text = await storage.getItem(INDEX_KEY);
    if (text === null) {
      return [];
    }
    const value = parse(text);
    if (Array.isArray(value) && value.every((id) => typeof id === 'string')) {
      return [...new Set<string>(value)];
    }
    const keys = await storage.getAllKeys();
    const entries = await Promise.all(
      keys
        .filter((key) => key.startsWith(ENTRY_PREFIX))
        .map((key) => readEntry(key.slice(ENTRY_PREFIX.length))),
    );
    return entries
      .filter((entry) => entry !== null)
      .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
      .map((entry) => entry.id);
  }

  async function writeIndex(ids: string[]): Promise<void> {
    await storage.setItem(INDEX_KEY, JSON.stringify(ids));
  }

  async function saveNow(analysis: AnalysisResult, reason: SaveReason, savedAt: string) {
    if (!isAnalysis(analysis)) {
      throw new Error('This result cannot be saved');
    }
    const { barcode, name, brand } = analysis.product;
    const id = barcode ? barcodeId(barcode) : `no-barcode-${newId()}`;
    const ids = await readIndex();

    // Not readEntry: if what is there cannot be read, don't overwrite it.
    const existing =
      reason === 'scan' ? parseEntry(await storage.getItem(ENTRY_PREFIX + id), id) : null;
    if (!existing?.confirmedFromPhoto) {
      const entry: HistoryEntry = {
        version: VERSION,
        id,
        barcode,
        name,
        brand,
        savedAt,
        confirmedFromPhoto: reason === 'photo',
        analysis,
      };
      await storage.setItem(ENTRY_PREFIX + id, JSON.stringify(entry));
    }

    const all = [id, ...ids.filter((other) => other !== id)];
    await writeIndex(all.slice(0, HISTORY_LIMIT));
    for (const dropped of all.slice(HISTORY_LIMIT)) {
      await storage.removeItem(ENTRY_PREFIX + dropped).catch(onError);
    }
  }

  return {
    /** Save a successful result. Never rejects: a storage failure must not get in a scan's way. */
    async save(analysis: AnalysisResult, reason: SaveReason): Promise<void> {
      const savedAt = now().toISOString();
      await inOrder(() => saveNow(analysis, reason, savedAt)).catch(onError);
    },

    /** The saved results, newest first, without any that cannot be read. */
    list(): Promise<HistoryEntry[]> {
      return inOrder(async () => {
        const entries = await Promise.all((await readIndex()).map(readEntry));
        return entries.filter((entry) => entry !== null);
      });
    },

    /** Remove one. The entry goes first: if the index write fails, nothing of it is left. */
    remove(id: string): Promise<void> {
      return inOrder(async () => {
        const ids = await readIndex();
        await storage.removeItem(ENTRY_PREFIX + id);
        await writeIndex(ids.filter((other) => other !== id));
      });
    },

    /** Remove everything, including any entry the index had lost. */
    clear(): Promise<void> {
      return inOrder(async () => {
        const keys = (await storage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
        // The index goes last, so a failure part way leaves the rest listed.
        for (const key of keys.filter((other) => other !== INDEX_KEY)) {
          await storage.removeItem(key);
        }
        await storage.removeItem(INDEX_KEY);
      });
    },
  };
}

export type History = ReturnType<typeof createHistory>;
