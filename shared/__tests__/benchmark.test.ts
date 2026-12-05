import { benchmarkFlags, computeTotals, rateBenchmark, type Estimate } from '../src';
import { profile, vanityEstimate } from './helpers';

describe('benchmarkFlags', () => {
  it('flags an hourly rate below the typical range with a one-tap suggestion', () => {
    const e = vanityEstimate();
    const cheap: Estimate = { ...e, pricing: { ...e.pricing, hourlyRate: { ...e.pricing.hourlyRate, value: 3000 } } };
    const flags = benchmarkFlags(cheap, computeTotals(cheap), profile);
    const f = flags.find((x) => x.kind === 'rate_below_typical')!;
    expect(f).toBeDefined();
    expect(f.suggested).toBe(rateBenchmark('plumber', 'US')!.low);
    expect(f.message).toMatch(/plumbers in California/);
  });

  it('does not flag a rate at the boundary', () => {
    const e = vanityEstimate();
    const atLow: Estimate = { ...e, pricing: { ...e.pricing, hourlyRate: { ...e.pricing.hourlyRate, value: rateBenchmark('plumber', 'US')!.low } } };
    expect(benchmarkFlags(atLow, computeTotals(atLow), profile).some((f) => f.kind === 'rate_below_typical')).toBe(false);
  });

  it('flags a total far below the job-type typical, but not an unknown job type', () => {
    const e = vanityEstimate();
    const tiny: Estimate = { ...e, materials: [], labour: [{ ...e.labour[0], hours: { ...e.labour[0].hours, value: { low: 1, high: 1 } } }] };
    const flags = benchmarkFlags(tiny, computeTotals(tiny), profile);
    expect(flags.some((f) => f.kind === 'total_below_typical')).toBe(true);
    expect(flags.some((f) => f.kind === 'hours_below_typical')).toBe(true);
    const unknown: Estimate = { ...tiny, jobType: null };
    expect(benchmarkFlags(unknown, computeTotals(unknown), profile).some((f) => f.kind === 'total_below_typical')).toBe(false);
  });

  it('is quiet for a sensible estimate', () => {
    const e = vanityEstimate();
    expect(benchmarkFlags(e, computeTotals(e), profile)).toEqual([]);
  });
});
