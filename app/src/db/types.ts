import type { Estimate, JobMeta, PriceObservation } from '@estimate/shared';

/** One job: the working estimate plus its quote/decision state. Both share the estimate id. */
export interface StoredJob {
  estimate: Estimate;
  meta: JobMeta;
}

export interface JobsRepo {
  /** Newest first. */
  loadAll(): Promise<StoredJob[]>;
  /** Insert or replace by id. */
  save(job: StoredJob): Promise<void>;
  delete(id: string): Promise<void>;
  /** Next customer-facing quote number. Never reused, even after a job is deleted. */
  nextQuoteNumber(): Promise<number>;
}

export interface PricesRepo {
  /** Oldest first. */
  loadAll(): Promise<PriceObservation[]>;
  /** Insert or replace by id, so re-running a write is harmless. */
  add(observation: PriceObservation): Promise<void>;
  /** Drop every observation for one material in one region. */
  forget(materialKey: string, region: string): Promise<void>;
}

export interface Database {
  jobs: JobsRepo;
  prices: PricesRepo;
  /** Small one-time markers, e.g. that the legacy AsyncStorage data was migrated. */
  getFlag(key: string): Promise<string | null>;
  setFlag(key: string, value: string): Promise<void>;
}
