import { create } from 'zustand';
import {
  canSetStatus, newJobMeta, snapshotQuote,
  type CollapseStrategy, type Estimate, type JobActuals, type JobMeta, type JobStatus, type MaterialLine, type PricedValue, type Range, type RejectionReason, type UserProfile,
} from '@estimate/shared';
import { getDatabase } from '@/db';

interface EstimatesState {
  /** True once saved jobs have been loaded from the database. */
  hydrated: boolean;
  byId: Record<string, Estimate>;
  /** Quote and decision state per estimate id. */
  jobs: Record<string, JobMeta>;
  order: string[];
  hydrate: () => Promise<void>;
  upsert: (e: Estimate) => void;
  update: (id: string, f: (e: Estimate) => Estimate) => void;
  remove: (id: string) => void;
  setMaterialPrice: (id: string, lineId: string, price: PricedValue | null, status: MaterialLine['pricingStatus'], parseVersion: number) => void;
  setCollapseMode: (id: string, mode: Estimate['pricing']['collapseMode']) => void;
  setDefaultCollapse: (id: string, s: CollapseStrategy) => void;
  /** Number (once) and freeze the quote as it is shared. Returns its quote number, or null if it couldn't be numbered. */
  markQuoted: (id: string, profile: UserProfile) => Promise<number | null>;
  setStatus: (id: string, status: JobStatus) => void;
  setRejection: (id: string, reason: RejectionReason | null, note: string) => void;
  setActuals: (id: string, actuals: JobActuals | null) => void;
}

const touch = (e: Estimate): Estimate => ({ ...e, updatedAt: new Date().toISOString() });

/** Recordings that produced nothing usable stay on screen for this session but are never saved. */
const isSaveable = (e: Estimate): boolean => e.status !== 'unusable' && e.status !== 'failed';

/** Pricing updates arrive in bursts; coalesce them into one write per job. */
const SAVE_DEBOUNCE_MS = 250;
const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleSave(id: string): void {
  const existing = pendingSaves.get(id);
  if (existing) clearTimeout(existing);
  pendingSaves.set(
    id,
    setTimeout(() => {
      pendingSaves.delete(id);
      void saveNow(id);
    }, SAVE_DEBOUNCE_MS),
  );
}

async function saveNow(id: string): Promise<void> {
  const existing = pendingSaves.get(id);
  if (existing) {
    clearTimeout(existing);
    pendingSaves.delete(id);
  }
  const { byId, jobs } = useEstimatesStore.getState();
  const estimate = byId[id];
  try {
    const db = await getDatabase();
    if (!estimate || !isSaveable(estimate)) {
      await db.jobs.delete(id);
      return;
    }
    const meta = jobs[id] ?? newJobMeta(id, estimate.createdAt);
    const updatedAt = estimate.updatedAt > meta.updatedAt ? estimate.updatedAt : meta.updatedAt;
    await db.jobs.save({ estimate, meta: { ...meta, updatedAt } });
  } catch (err) {
    console.warn('Could not save the job:', err);
  }
}

/** Write pending saves now, e.g. when the app is backgrounded or the page is closing. */
export async function flushSaves(): Promise<void> {
  await Promise.all([...pendingSaves.keys()].map(saveNow));
}

export const useEstimatesStore = create<EstimatesState>()((set, get) => {
  const setMeta = (id: string, f: (m: JobMeta) => JobMeta): void => {
    const cur = get().jobs[id];
    if (!cur) return;
    const next = f(cur);
    if (next === cur) return;
    set((s) => ({ jobs: { ...s.jobs, [id]: { ...next, updatedAt: new Date().toISOString() } } }));
    scheduleSave(id);
  };

  return {
    hydrated: false,
    byId: {},
    jobs: {},
    order: [],

    hydrate: async () => {
      try {
        const stored = await (await getDatabase()).jobs.loadAll();
        set((s) => ({
          // Anything created while loading (a recording started on a slow open) wins over the saved copy.
          byId: { ...Object.fromEntries(stored.map((j) => [j.meta.id, j.estimate])), ...s.byId },
          jobs: { ...Object.fromEntries(stored.map((j) => [j.meta.id, j.meta])), ...s.jobs },
          order: [...s.order, ...stored.map((j) => j.meta.id).filter((id) => !s.order.includes(id))],
          hydrated: true,
        }));
      } catch (err) {
        console.warn('Could not load saved jobs:', err);
        set({ hydrated: true });
      }
    },

    upsert: (e) => {
      set((s) => ({
        byId: { ...s.byId, [e.id]: e },
        jobs: s.jobs[e.id] ? s.jobs : { ...s.jobs, [e.id]: newJobMeta(e.id, e.createdAt) },
        order: s.order.includes(e.id) ? s.order : [e.id, ...s.order],
      }));
      scheduleSave(e.id);
    },

    update: (id, f) => {
      const cur = get().byId[id];
      if (!cur) return;
      set((s) => ({ byId: { ...s.byId, [id]: touch(f(cur)) } }));
      scheduleSave(id);
    },

    remove: (id) => {
      const existing = pendingSaves.get(id);
      if (existing) {
        clearTimeout(existing);
        pendingSaves.delete(id);
      }
      set((s) => {
        const { [id]: _estimate, ...byId } = s.byId;
        const { [id]: _meta, ...jobs } = s.jobs;
        return { byId, jobs, order: s.order.filter((x) => x !== id) };
      });
      void getDatabase()
        .then((db) => db.jobs.delete(id))
        .catch((err: unknown) => console.warn('Could not delete the job:', err));
    },

    setMaterialPrice: (id, lineId, price, status, parseVersion) => {
      const cur = get().byId[id];
      if (!cur || cur.parseVersion !== parseVersion) return; // stale response
      set((s) => ({
        byId: {
          ...s.byId,
          [id]: touch({
            ...cur,
            materials: cur.materials.map((m) => (m.id === lineId ? { ...m, unitPrice: price ?? m.unitPrice, pricingStatus: status } : m)),
          }),
        },
      }));
      scheduleSave(id);
    },

    setCollapseMode: (id, collapseMode) => get().update(id, (e) => ({ ...e, pricing: { ...e.pricing, collapseMode } })),
    setDefaultCollapse: (id, defaultCollapse) => get().update(id, (e) => ({ ...e, pricing: { ...e.pricing, defaultCollapse } })),

    markQuoted: async (id, profile) => {
      const meta = get().jobs[id];
      if (!get().byId[id] || !meta) return null;
      // Once the customer has decided, the quote they saw stays frozen.
      if (meta.status !== 'draft' && meta.status !== 'quoted') return meta.quoteNumber;
      let quoteNumber = meta.quoteNumber;
      if (quoteNumber === null) {
        try {
          quoteNumber = await (await getDatabase()).jobs.nextQuoteNumber();
        } catch (err) {
          console.warn('Could not number the quote:', err);
          return null;
        }
      }
      const number = quoteNumber;
      const estimate = get().byId[id];
      if (!estimate) return null;
      const now = new Date().toISOString();
      setMeta(id, (m) =>
        m.status === 'draft' || m.status === 'quoted'
          ? { ...m, status: 'quoted', quoteNumber: m.quoteNumber ?? number, quotedAt: now, snapshot: snapshotQuote(estimate, profile, m.quoteNumber ?? number, now) }
          : m,
      );
      await saveNow(id);
      return get().jobs[id]?.quoteNumber ?? number;
    },

    setStatus: (id, status) =>
      setMeta(id, (m) => {
        if (!canSetStatus(m.status, status)) return m;
        const decided = status === 'accepted' || status === 'rejected' || status === 'no_response';
        return {
          ...m,
          status,
          decidedAt: decided ? new Date().toISOString() : null,
          rejectionReason: status === 'rejected' ? m.rejectionReason : null,
          rejectionNote: status === 'rejected' ? m.rejectionNote : '',
        };
      }),

    setRejection: (id, rejectionReason, rejectionNote) => setMeta(id, (m) => (m.status === 'rejected' ? { ...m, rejectionReason, rejectionNote } : m)),

    setActuals: (id, actuals) => setMeta(id, (m) => ({ ...m, actuals })),
  };
});

export const selectEstimate = (id: string) => (s: EstimatesState) => s.byId[id];
export const selectJob = (id: string) => (s: EstimatesState) => s.jobs[id];

export type { Range };
