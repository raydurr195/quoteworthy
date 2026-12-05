/** A numeric range. A point value is represented as low === high. */
export interface Range {
  low: number;
  high: number;
}

export const point = (v: number): Range => ({ low: v, high: v });
export const isPoint = (r: Range): boolean => r.low === r.high;
export const range = (low: number, high: number): Range =>
  low <= high ? { low, high } : { low: high, high: low };

export const add = (a: Range, b: Range): Range => ({ low: a.low + b.low, high: a.high + b.high });
/** Multiply two non-negative ranges. */
export const mul = (a: Range, b: Range): Range => ({ low: a.low * b.low, high: a.high * b.high });
export const scale = (r: Range, k: number): Range => ({ low: r.low * k, high: r.high * k });
export const sum = (rs: Range[]): Range => rs.reduce(add, point(0));
export const mapRange = (r: Range, f: (n: number) => number): Range => ({ low: f(r.low), high: f(r.high) });

export type CollapseStrategy = 'midpoint' | 'low' | 'high' | { fixed: number };

export const collapse = (r: Range, s: CollapseStrategy): number => {
  if (typeof s === 'object') return s.fixed;
  if (s === 'low') return r.low;
  if (s === 'high') return r.high;
  return (r.low + r.high) / 2;
};

/** Round every bound to the nearest multiple of `step` (step <= 0 disables rounding). */
export const roundRange = (r: Range, step: number): Range =>
  step > 0 ? mapRange(r, (n) => Math.round(n / step) * step) : r;

export const roundTo = (n: number, step: number): number => (step > 0 ? Math.round(n / step) * step : n);

/** Relative spread of a range as a fraction of its midpoint (0 for a point). */
export const spread = (r: Range): number => {
  const mid = (r.low + r.high) / 2;
  return mid === 0 ? 0 : (r.high - r.low) / mid;
};
