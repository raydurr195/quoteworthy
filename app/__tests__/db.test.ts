import { applyParse, newEstimate, newJobMeta, observationFrom, vanityFixture } from '@estimate/shared';
import { createMemoryDatabase, type MemorySnapshot } from '@/db/memory';
import { databaseRegistry } from '@/db/registry';
import { defaultProfile } from '@/store/profileStore';

const NOW = '2026-09-05T10:00:00.000Z';
const estimate = () => applyParse(newEstimate(defaultProfile(), [], NOW), vanityFixture.output, {}, NOW);

describe('memory database', () => {
  it('upserts jobs, lists newest first and hands out copies', async () => {
    const db = createMemoryDatabase();
    const a = estimate();
    const b = estimate();
    await db.jobs.save({ estimate: a, meta: newJobMeta(a.id, '2026-09-01T00:00:00.000Z') });
    await db.jobs.save({ estimate: b, meta: newJobMeta(b.id, '2026-09-02T00:00:00.000Z') });
    await db.jobs.save({ estimate: { ...a, jobTitle: 'Renamed' }, meta: newJobMeta(a.id, '2026-09-01T00:00:00.000Z') });

    const jobs = await db.jobs.loadAll();
    expect(jobs.map((j) => j.meta.id)).toEqual([b.id, a.id]);
    expect(jobs[1].estimate.jobTitle).toBe('Renamed');
    jobs[0].estimate.jobTitle = 'mutated';
    expect((await db.jobs.loadAll())[0].estimate.jobTitle).not.toBe('mutated');

    await db.jobs.delete(a.id);
    expect((await db.jobs.loadAll()).map((j) => j.meta.id)).toEqual([b.id]);
  });

  it('never reuses a quote number', async () => {
    const db = createMemoryDatabase();
    expect(await db.jobs.nextQuoteNumber()).toBe(1);
    expect(await db.jobs.nextQuoteNumber()).toBe(2);
    await db.jobs.delete('anything');
    expect(await db.jobs.nextQuoteNumber()).toBe(3);
  });

  it('adds observations idempotently and forgets one material per region', async () => {
    const db = createMemoryDatabase();
    const tap = estimate().materials.find((m) => m.id === 'mat_tap')!;
    const obs = observationFrom({ material: tap, region: 'US', currency: 'USD', unitPrice: { low: 5999, high: 5999 }, source: 'corrected', now: NOW })!;
    await db.prices.add(obs);
    await db.prices.add(obs);
    expect(await db.prices.loadAll()).toHaveLength(1);
    await db.prices.forget(obs.materialKey, 'US');
    expect(await db.prices.loadAll()).toHaveLength(0);
  });

  it('restores everything from the snapshot it reports', async () => {
    const saved: { current: MemorySnapshot | null } = { current: null };
    const db = createMemoryDatabase({}, (s) => {
      saved.current = JSON.parse(JSON.stringify(s)) as MemorySnapshot;
    });
    const e = estimate();
    const tap = e.materials.find((m) => m.id === 'mat_tap')!;
    await db.jobs.save({ estimate: e, meta: newJobMeta(e.id, NOW) });
    await db.prices.add(observationFrom({ material: tap, region: 'US', currency: 'USD', unitPrice: { low: 1, high: 2 }, source: 'lookup', now: NOW })!);
    await db.setFlag('seen', 'yes');
    await db.jobs.nextQuoteNumber();

    const restored = createMemoryDatabase(saved.current!);
    expect(await restored.jobs.loadAll()).toHaveLength(1);
    expect(await restored.prices.loadAll()).toHaveLength(1);
    expect(await restored.getFlag('seen')).toBe('yes');
    expect(await restored.jobs.nextQuoteNumber()).toBe(2);
  });
});

describe('databaseRegistry', () => {
  it('opens once, honours an override, and retries a failed open', async () => {
    let opens = 0;
    const registry = databaseRegistry(async () => {
      opens++;
      if (opens === 1) throw new Error('disk full');
      return createMemoryDatabase();
    });
    await expect(registry.getDatabase()).rejects.toThrow('disk full');
    const first = await registry.getDatabase();
    expect(await registry.getDatabase()).toBe(first);
    expect(opens).toBe(2);

    const override = createMemoryDatabase();
    registry.setDatabase(override);
    expect(await registry.getDatabase()).toBe(override);
    registry.setDatabase(null);
    expect(await registry.getDatabase()).toBe(first);
  });
});
