import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyParse, newEstimate, observationFrom, priced, vanityFixture, type Estimate } from '@estimate/shared';
import { setDatabase } from '@/db';
import { createMemoryDatabase } from '@/db/memory';
import type { Database } from '@/db/types';
import { defaultProfile, useProfileStore } from '@/store/profileStore';
import { flushSaves, useEstimatesStore } from '@/store/estimatesStore';
import { useLearningStore } from '@/store/learningStore';
import { usePricesStore } from '@/store/pricesStore';

let db: Database;
const vanity = (): Estimate => ({ ...applyParse(newEstimate(defaultProfile(), []), vanityFixture.output), status: 'ready' });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  await AsyncStorage.clear();
  db = createMemoryDatabase();
  setDatabase(db);
  useProfileStore.setState({ profile: defaultProfile() });
  useEstimatesStore.setState({ byId: {}, jobs: {}, order: [], hydrated: true });
  useLearningStore.setState({ preferences: {} });
  usePricesStore.setState({ byKey: {}, hydrated: true });
});

afterEach(async () => {
  await flushSaves();
});

describe('profile store', () => {
  it('derives currency and units from region and persists', async () => {
    useProfileStore.getState().setRegion('US');
    useProfileStore.getState().setRate(7500);
    useProfileStore.getState().completeOnboarding();
    const p = useProfileStore.getState().profile;
    expect(p.currency).toBe('USD');
    expect(p.units).toBe('imperial');
    expect(p.onboarded).toBe(true);
    await tick();
    const raw = await AsyncStorage.getItem('quoteworthy.profile');
    expect(JSON.parse(raw!).state.profile.hourlyRate).toBe(7500);
  });
});

describe('estimates store', () => {
  it('ignores stale price responses from an earlier parse version', () => {
    const e = vanity();
    useEstimatesStore.getState().upsert(e);
    const price = priced({ low: 100, high: 100 }, { kind: 'estimated', rationale: 'x' });
    useEstimatesStore.getState().setMaterialPrice(e.id, 'mat_tap', price, 'resolved', e.parseVersion - 1);
    expect(useEstimatesStore.getState().byId[e.id].materials.find((m) => m.id === 'mat_tap')!.unitPrice).toBeNull();
    useEstimatesStore.getState().setMaterialPrice(e.id, 'mat_tap', price, 'resolved', e.parseVersion);
    expect(useEstimatesStore.getState().byId[e.id].materials.find((m) => m.id === 'mat_tap')!.unitPrice).toEqual(price);
  });

  it('keeps newest first and removes from the database too', async () => {
    const a = vanity();
    const b = vanity();
    useEstimatesStore.getState().upsert(a);
    useEstimatesStore.getState().upsert(b);
    expect(useEstimatesStore.getState().order).toEqual([b.id, a.id]);
    await flushSaves();
    useEstimatesStore.getState().remove(a.id);
    expect(useEstimatesStore.getState().order).toEqual([b.id]);
    await tick();
    expect((await db.jobs.loadAll()).map((j) => j.meta.id)).toEqual([b.id]);
  });

  it('saves jobs as drafts and hydrates them back', async () => {
    const e = vanity();
    useEstimatesStore.getState().upsert(e);
    await flushSaves();
    expect((await db.jobs.loadAll()).map((j) => j.meta)).toEqual([expect.objectContaining({ id: e.id, status: 'draft', quoteNumber: null })]);

    useEstimatesStore.setState({ byId: {}, jobs: {}, order: [], hydrated: false });
    await useEstimatesStore.getState().hydrate();
    const state = useEstimatesStore.getState();
    expect(state).toMatchObject({ hydrated: true, order: [e.id] });
    expect(state.byId[e.id].jobTitle).toBe(e.jobTitle);
    expect(state.jobs[e.id].status).toBe('draft');
  });

  it('never saves an unusable recording, and deletes a job that turns unusable', async () => {
    const e = vanity();
    useEstimatesStore.getState().upsert(e);
    await flushSaves();
    expect(await db.jobs.loadAll()).toHaveLength(1);

    useEstimatesStore.getState().update(e.id, (x) => ({ ...x, status: 'unusable' }));
    await flushSaves();
    expect(await db.jobs.loadAll()).toHaveLength(0);
    expect(useEstimatesStore.getState().byId[e.id]).toBeDefined(); // still on screen this session

    const failed = { ...vanity(), status: 'failed' as const };
    useEstimatesStore.getState().upsert(failed);
    await flushSaves();
    expect(await db.jobs.loadAll()).toHaveLength(0);
  });

  it('numbers a quote once, refreshes it when re-shared, and freezes it after a decision', async () => {
    const e = vanity();
    const { upsert, update, markQuoted, setStatus } = useEstimatesStore.getState();
    upsert(e);

    expect(await markQuoted(e.id, defaultProfile())).toBe(1);
    expect(useEstimatesStore.getState().jobs[e.id]).toMatchObject({ status: 'quoted', quoteNumber: 1 });

    update(e.id, (x) => ({ ...x, jobTitle: 'Edited' }));
    expect(await markQuoted(e.id, defaultProfile())).toBe(1);
    expect(useEstimatesStore.getState().jobs[e.id].snapshot?.estimate.jobTitle).toBe('Edited');

    setStatus(e.id, 'accepted');
    expect(useEstimatesStore.getState().jobs[e.id].decidedAt).not.toBeNull();
    update(e.id, (x) => ({ ...x, jobTitle: 'After the decision' }));
    expect(await markQuoted(e.id, defaultProfile())).toBe(1);
    expect(useEstimatesStore.getState().jobs[e.id].snapshot?.estimate.jobTitle).toBe('Edited');

    await flushSaves();
    const [saved] = await db.jobs.loadAll();
    expect(saved.meta).toMatchObject({ status: 'accepted', quoteNumber: 1 });
    expect(saved.meta.snapshot?.estimate.jobTitle).toBe('Edited');
    expect(saved.estimate.jobTitle).toBe('After the decision');
  });

  it('only records a rejection reason on rejected jobs, and drafts become quotes only by sharing', async () => {
    const e = vanity();
    const s = () => useEstimatesStore.getState();
    s().upsert(e);
    s().setStatus(e.id, 'accepted');
    expect(s().jobs[e.id].status).toBe('draft');

    await s().markQuoted(e.id, defaultProfile());
    s().setRejection(e.id, 'too_expensive', 'ignored while quoted');
    expect(s().jobs[e.id].rejectionReason).toBeNull();

    s().setStatus(e.id, 'rejected');
    s().setRejection(e.id, 'too_expensive', 'Went with a cheaper quote');
    expect(s().jobs[e.id]).toMatchObject({ status: 'rejected', rejectionReason: 'too_expensive', rejectionNote: 'Went with a cheaper quote' });

    s().setStatus(e.id, 'accepted');
    expect(s().jobs[e.id]).toMatchObject({ status: 'accepted', rejectionReason: null, rejectionNote: '' });

    s().setActuals(e.id, { hours: 5, materialsCents: 18_000, completedAt: '2026-09-10T00:00:00.000Z', note: '' });
    await flushSaves();
    expect((await db.jobs.loadAll())[0].meta.actuals).toEqual({ hours: 5, materialsCents: 18_000, completedAt: '2026-09-10T00:00:00.000Z', note: '' });
  });
});

describe('learning store', () => {
  it('remembers and forgets a preference', () => {
    const tap = vanity().materials.find((m) => m.id === 'mat_tap')!;
    useLearningStore.getState().prefer({ material: tap, jobType: null, brand: 'Moen' });
    expect(useLearningStore.getState().preferences['basin mixer tap'].preferredBrand).toBe('Moen');
    useLearningStore.getState().forgetPreference('basin mixer tap');
    expect(useLearningStore.getState().preferences['basin mixer tap']).toBeUndefined();
  });
});

describe('prices store', () => {
  it('records observations, saves them, forgets a material and hydrates back', async () => {
    const tap = vanity().materials.find((m) => m.id === 'mat_tap')!;
    const record = (cents: number) => usePricesStore.getState().record(observationFrom({ material: tap, region: 'US', currency: 'USD', unitPrice: { low: cents, high: cents }, source: 'corrected' }));
    record(5999);
    record(6200);
    expect(usePricesStore.getState().byKey['basin mixer tap|US']).toHaveLength(2);
    await tick();
    expect(await db.prices.loadAll()).toHaveLength(2);

    usePricesStore.setState({ byKey: {}, hydrated: false });
    await usePricesStore.getState().hydrate();
    expect(usePricesStore.getState()).toMatchObject({ hydrated: true });
    expect(usePricesStore.getState().byKey['basin mixer tap|US']).toHaveLength(2);

    usePricesStore.getState().forget('basin mixer tap|US');
    expect(usePricesStore.getState().byKey['basin mixer tap|US']).toBeUndefined();
    await tick();
    expect(await db.prices.loadAll()).toHaveLength(0);
  });
});
