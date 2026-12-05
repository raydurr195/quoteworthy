import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyParse, newEstimate, vanityFixture } from '@estimate/shared';
import { createMemoryDatabase } from '@/db/memory';
import { LEGACY_FLAG, migrateLegacy } from '@/db/migrateLegacy';
import { defaultProfile } from '@/store/profileStore';

const NOW = '2026-09-05T10:00:00.000Z';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('migrateLegacy', () => {
  it('moves usable estimates and remembered prices into the database once', async () => {
    const ready = { ...applyParse(newEstimate(defaultProfile(), [], NOW), vanityFixture.output, {}, NOW), status: 'ready' as const };
    const dead = { ...newEstimate(defaultProfile(), [], NOW), status: 'unusable' as const };
    await AsyncStorage.setItem('quoteworthy.estimates', JSON.stringify({ state: { byId: { [ready.id]: ready, [dead.id]: dead }, order: [ready.id, dead.id] }, version: 1 }));
    const memory = {
      key: 'basin mixer tap|US', displayName: 'Basin mixer tap', unit: 'each', currency: 'USD', region: 'US', unitPrice: 5999,
      supplier: null, brand: null, sourceUrl: null, origin: 'corrected', updatedAt: NOW, timesUsed: 2,
    };
    const pref = { key: 'basin mixer tap', displayName: 'Basin mixer tap', preferredBrand: 'Moen', preferredSupplier: null, typicalQuantity: { byJobType: {}, overall: null }, timesUsed: 1, lastUsedAt: NOW };
    await AsyncStorage.setItem('quoteworthy.learning', JSON.stringify({ state: { priceMemory: { [memory.key]: memory }, preferences: { [pref.key]: pref } }, version: 1 }));

    const db = createMemoryDatabase();
    expect(await migrateLegacy(db)).toEqual({ jobs: 1, prices: 1 });

    const jobs = await db.jobs.loadAll();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].meta).toMatchObject({ id: ready.id, status: 'draft', quoteNumber: null, createdAt: ready.createdAt });
    expect(jobs[0].estimate.jobTitle).toBe(ready.jobTitle);
    expect(await db.prices.loadAll()).toEqual([
      expect.objectContaining({ materialKey: 'basin mixer tap', region: 'US', source: 'corrected', unitPrice: { low: 5999, high: 5999 }, observedAt: NOW }),
    ]);

    expect(await AsyncStorage.getItem('quoteworthy.estimates')).toBeNull();
    const learning = JSON.parse((await AsyncStorage.getItem('quoteworthy.learning'))!);
    expect(learning.version).toBe(1);
    expect(learning.state.priceMemory).toBeUndefined();
    expect(learning.state.preferences[pref.key].preferredBrand).toBe('Moen');

    expect(await migrateLegacy(db)).toEqual({ jobs: 0, prices: 0 });
    expect(await db.prices.loadAll()).toHaveLength(1);
  });

  it('only sets its flag on a fresh install', async () => {
    const db = createMemoryDatabase();
    expect(await migrateLegacy(db)).toEqual({ jobs: 0, prices: 0 });
    expect(await db.getFlag(LEGACY_FLAG)).not.toBeNull();
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});
