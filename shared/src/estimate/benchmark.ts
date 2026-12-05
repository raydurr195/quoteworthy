import type { Estimate } from '../domain/estimate';
import type { UserProfile } from '../domain/profile';
import { collapse, type Range } from '../domain/range';
import { jobTypeBenchmark, rateBenchmark } from '../data/benchmarks';
import { TRADE_NOUN } from '../data/trades';
import { REGION_INFO } from '../data/regions';
import { formatMoney, formatMoneyRange } from '../format/money';
import type { Totals } from './totals';

export type BenchmarkFlagKind = 'rate_below_typical' | 'total_below_typical' | 'hours_below_typical';

export interface BenchmarkFlag {
  kind: BenchmarkFlagKind;
  message: string;
  /** Typical range the flag compares against (minor units for money, hours for hours). */
  typical: Range;
  /** A one-tap value to adopt, if applicable. */
  suggested: number | null;
}

export const TOTAL_TOLERANCE = 0.8;

export function benchmarkFlags(e: Estimate, totals: Totals, profile: UserProfile): BenchmarkFlag[] {
  const flags: BenchmarkFlag[] = [];
  const region = REGION_INFO[profile.region];
  const cur = e.pricing.currency;

  const rb = rateBenchmark(profile.trade, profile.region);
  if (rb && e.pricing.hourlyRate.value < rb.low) {
    flags.push({
      kind: 'rate_below_typical',
      message: `Your rate is below typical for ${TRADE_NOUN[profile.trade]} in ${region.label} (${formatMoneyRange({ low: rb.low, high: rb.high }, cur)}/h).`,
      typical: { low: rb.low, high: rb.high },
      suggested: rb.low,
    });
  }

  const jb = jobTypeBenchmark(e.jobType);
  if (jb) {
    const typicalTotal = jb.typicalTotal[profile.region];
    const mid = collapse(totals.total, 'midpoint');
    if (typicalTotal && totals.materialCount + e.labour.length > 0 && mid < TOTAL_TOLERANCE * typicalTotal.low) {
      flags.push({
        kind: 'total_below_typical',
        message: `This total is below what this kind of job usually goes for in ${region.label} (typically ${formatMoneyRange(typicalTotal, cur)}).`,
        typical: typicalTotal,
        suggested: null,
      });
    }
    if (e.labour.length > 0 && totals.labourHours.high < jb.typicalHours.low) {
      flags.push({
        kind: 'hours_below_typical',
        message: `You've allowed ${totals.labourHours.high} h; this job typically takes ${jb.typicalHours.low}–${jb.typicalHours.high} h.`,
        typical: jb.typicalHours,
        suggested: jb.typicalHours.low,
      });
    }
  }
  return flags;
}

export { formatMoney };
