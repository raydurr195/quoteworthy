import { createMemoryDatabase, type MemorySnapshot } from './memory';
import { databaseRegistry } from './registry';

const STORAGE_KEY = 'quoteworthy.db';

/** Web keeps the same repositories in memory and mirrors every change to localStorage. */
async function openWeb() {
  let initial: Partial<MemorySnapshot> = {};
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) initial = JSON.parse(raw) as Partial<MemorySnapshot>;
  } catch (err) {
    console.warn('Could not read saved jobs and prices from browser storage:', err);
  }
  return createMemoryDatabase(initial, (snapshot) => {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (err) {
      console.warn('Could not save jobs and prices to browser storage:', err);
    }
  });
}

export const { getDatabase, setDatabase } = databaseRegistry(openWeb);
export type { Database, StoredJob } from './types';
