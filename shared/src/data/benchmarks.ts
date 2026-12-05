import type { Range } from '../domain/range';
import type { Region } from './regions';
import type { TradeKey } from './trades';
import { BENCHMARK_DATA } from './benchmarks.data';

export interface RateBenchmark {
  low: number;
  typical: number;
  high: number;
}
export interface JobTypeBenchmark {
  typicalHours: Range;
  typicalTotal: Record<Region, Range>;
}
export interface Benchmarks {
  hourlyRates: Record<TradeKey, Record<Region, RateBenchmark>>;
  jobTypes: Record<string, JobTypeBenchmark>;
}

export const BENCHMARKS = BENCHMARK_DATA as unknown as Benchmarks;

export const rateBenchmark = (trade: TradeKey, region: Region): RateBenchmark | null =>
  BENCHMARKS.hourlyRates[trade]?.[region] ?? null;

export const jobTypeBenchmark = (jobType: string | null): JobTypeBenchmark | null =>
  jobType ? BENCHMARKS.jobTypes[jobType] ?? null : null;
