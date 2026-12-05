import AsyncStorage from '@react-native-async-storage/async-storage';
import { newJobMeta, type Currency, type Estimate, type Region, type Unit } from '@estimate/shared';
import type { Database } from './types';

export const LEGACY_FLAG = 'legacy_asyncstorage_migrated';
const ESTIMATES_KEY = 'quoteworthy.estimates';
const LEARNING_KEY = 'quoteworthy.learning';

/** The remembered-price shape the app saved before price history existed. */
interface LegacyPriceMemory {
  key: string;
  displayName: string;
  unit: Unit;
  currency: Currency;
  region: Region;
  unitPrice: number;
  supplier: string | null;
  brand: string | null;
  sourceUrl: string | null;
  origin: 'corrected' | 'quoted';
  updatedAt: string;
}

type Persisted<T> = { state?: T; version?: number };

function readPersisted<T>(raw: string | null): Persisted<T> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Persisted<T>;
  } catch {
    return null;
  }
}

/**
 * One-time move from the old AsyncStorage blobs into the database: usable
 * estimates become draft jobs and remembered prices become observations.
 * Safe to re-run if interrupted: ids are stable and writes are upserts; a flag
 * stops it once it has finished.
 */
export async function migrateLegacy(db: Database): Promise<{ jobs: number; prices: number }> {
  if (await db.getFlag(LEGACY_FLAG)) return { jobs: 0, prices: 0 };
  const estimates = readPersisted<{ byId?: Record<string, Estimate> }>(await AsyncStorage.getItem(ESTIMATES_KEY));
  const learning = readPersisted<{ priceMemory?: Record<string, LegacyPriceMemory>; preferences?: unknown }>(await AsyncStorage.getItem(LEARNING_KEY));

  let jobs = 0;
  for (const e of Object.values(estimates?.state?.byId ?? {})) {
    if (e.status === 'unusable' || e.status === 'failed') continue;
    const client = e.client ? { name: e.client.name, address: e.client.address, contact: e.client.contact ?? '' } : null;
    await db.jobs.save({ estimate: { ...e, client }, meta: { ...newJobMeta(e.id, e.createdAt), updatedAt: e.updatedAt } });
    jobs++;
  }

  let prices = 0;
  for (const p of Object.values(learning?.state?.priceMemory ?? {})) {
    const materialKey = p.key.includes('|') ? p.key.slice(0, p.key.lastIndexOf('|')) : p.key;
    if (!materialKey) continue;
    await db.prices.add({
      id: `legacy_${p.key}`,
      materialKey,
      region: p.region,
      displayName: p.displayName,
      unit: p.unit,
      unitPrice: { low: p.unitPrice, high: p.unitPrice },
      currency: p.currency,
      supplier: p.supplier,
      brand: p.brand,
      source: p.origin,
      sourceUrl: p.sourceUrl,
      observedAt: p.updatedAt,
      jobId: null,
    });
    prices++;
  }

  await db.setFlag(LEGACY_FLAG, new Date().toISOString());
  if (estimates) await AsyncStorage.removeItem(ESTIMATES_KEY);
  if (learning?.state?.priceMemory) {
    await AsyncStorage.setItem(LEARNING_KEY, JSON.stringify({ ...learning, state: { preferences: learning.state.preferences ?? {} } }));
  }
  return { jobs, prices };
}
